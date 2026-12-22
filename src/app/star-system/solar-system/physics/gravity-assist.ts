import { BODIES, BodyKey, DAY, GM_SUN } from './bodies';
import { Ephemeris } from './ephemeris';
import { lambert } from './lambert';
import { escapeBurn } from './transfers';
import { distance, dot, norm, sub, Vec3 } from './vec3';

export const YEAR = 365.25 * DAY;
/** Never pass closer to a planet's centre than this many radii; Jupiter's radiation is brutal. */
const CLOSEST_FLYBY = 1.5;

export interface AssistPlan {
  departure: number;
  flyby: number;
  arrival: number;
  launchBurn: number;
  /** Burn at closest approach that makes the two halves of the trip fit together, km/s. */
  flybyBurn: number;
  /** Closest approach to the centre of the flyby planet, km. */
  periapsis: number;
  /** Free change of speed relative to the Sun, km/s. */
  gain: number;
  arrivalSpeed: number;
}

/**
 * Bends an incoming path (speed relative to the planet) into an outgoing one.
 * Returns the closest approach that gives the needed turn and the burn needed there,
 * or null if the planet cannot turn the craft that sharply.
 */
export function flyby(vIn: Vec3, vOut: Vec3, planet: BodyKey): { periapsis: number; burn: number } | null {
  const { gm, radiusKm } = BODIES[planet];
  const a = norm(vIn), b = norm(vOut);
  const turn = Math.acos(Math.min(1, Math.max(-1, dot(vIn, vOut) / (a * b))));
  const turnAt = (rp: number) => Math.asin(1 / (1 + rp * a * a / gm)) + Math.asin(1 / (1 + rp * b * b / gm));
  let low = radiusKm * CLOSEST_FLYBY, high = 1e9;
  if (turnAt(low) < turn) { return null; }
  for (let i = 0; i < 60; i++) {
    const mid = Math.sqrt(low * high);
    if (turnAt(mid) > turn) { low = mid; } else { high = mid; }
  }
  const speed = (v: number) => Math.sqrt(v * v + 2 * gm / low);
  return { periapsis: low, burn: Math.abs(speed(b) - speed(a)) };
}

export function evaluateAssist(eph: Ephemeris, via: BodyKey, target: BodyKey,
  departure: number, flybyTime: number, arrival: number): AssistPlan | null {
  const sun = [departure, flybyTime, arrival].map(t => eph.state('sun', t));
  const planets = [eph.state('earth', departure), eph.state(via, flybyTime), eph.state(target, arrival)]
    .map((p, i) => ({ r: sub(p.r, sun[i].r), v: sub(p.v, sun[i].v) }));
  const first = lambert(planets[0].r, planets[1].r, flybyTime - departure, GM_SUN);
  const second = first && lambert(planets[1].r, planets[2].r, arrival - flybyTime, GM_SUN);
  if (!first || !second) { return null; }
  const pass = flyby(sub(first.v2, planets[1].v), sub(second.v1, planets[1].v), via);
  return pass && {
    departure, flyby: flybyTime, arrival,
    launchBurn: escapeBurn(distance(first.v1, planets[0].v)),
    flybyBurn: pass.burn,
    periapsis: pass.periapsis,
    gain: norm(second.v1) - norm(first.v2),
    arrivalSpeed: distance(second.v2, planets[2].v)
  };
}

export interface AssistSearch {
  /** Latest departure after `now`, seconds. */
  wait: number;
  firstLeg: [number, number];
  secondLeg: [number, number];
}

/** Jupiter and Neptune line up every 12.8 years; this covers one full cycle. */
export const NEPTUNE_SEARCH: AssistSearch = {
  wait: 13 * YEAR, firstLeg: [1 * YEAR, 3.5 * YEAR], secondLeg: [4 * YEAR, 12 * YEAR]
};

/** Engine work, with a small price on time so that a much shorter trip can win over a tiny saving. */
export const assistCost = (p: AssistPlan) => p.launchBurn + p.flybyBurn + 0.05 * (p.arrival - p.departure) / YEAR;

/** Small repeatable random generator (mulberry32), so the same date always gives the same plan. */
function randomNumbers(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Finds the best gravity-assist trip by letting a swarm of candidate trips flow like a fluid
 * through the space of launch, flyby and arrival dates. Each particle keeps some of its momentum
 * and is drawn towards low-cost regions found by itself and by its own stream (particle swarm
 * optimisation). Separate streams keep the swarm from collapsing into the first valley it finds.
 */
export function planGravityAssist(eph: Ephemeris, now: number, via: BodyKey = 'jupiter', target: BodyKey = 'neptune',
  search = NEPTUNE_SEARCH, streams = 13, particles = 40, rounds = 60): AssistPlan | null {
  const random = randomNumbers(1);
  const evaluate = (x: number[]) => {
    const departure = now + x[0] * search.wait;
    const pass = departure + search.firstLeg[0] + x[1] * (search.firstLeg[1] - search.firstLeg[0]);
    return evaluateAssist(eph, via, target, departure, pass,
      pass + search.secondLeg[0] + x[2] * (search.secondLeg[1] - search.secondLeg[0]));
  };
  let best: AssistPlan | null = null;
  for (let s = 0; s < streams; s++) {
    let streamCost = Infinity, streamBest = [0.5, 0.5, 0.5];
    const swarm = Array.from({ length: particles }, () => {
      // Each stream starts in its own stretch of launch dates.
      const x = [(s + random()) / streams, random(), random()];
      return { x, v: x.map(() => (random() - 0.5) * 0.1), best: x, cost: Infinity };
    });
    for (let round = 0; round < rounds; round++) {
      for (const p of swarm) {
        const plan = evaluate(p.x), cost = plan ? assistCost(plan) : Infinity;
        if (cost < p.cost) { p.cost = cost; p.best = p.x; }
        if (cost < streamCost) { streamCost = cost; streamBest = p.x; }
        if (plan && cost < (best ? assistCost(best) : Infinity)) { best = plan; }
      }
      for (const p of swarm) {
        p.v = p.v.map((v, k) => 0.72 * v + 1.49 * random() * (p.best[k] - p.x[k]) + 1.49 * random() * (streamBest[k] - p.x[k]));
        p.x = p.x.map((x, k) => Math.min(1, Math.max(0, x + p.v[k])));
      }
    }
  }
  return best;
}
