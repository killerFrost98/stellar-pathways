import { BODIES, BODY_KEYS, BodyKey, GM_SUN } from './bodies';
import { Ephemeris, State } from './ephemeris';
import { lambert } from './lambert';
import { add, norm, scale, sub, Vec3 } from './vec3';

export type Thrust = (t: number) => Vec3;

/**
 * Radius within which a planet, not the Sun, dominates (km).
 * Inside it the escape or arrival burn is accounted for separately (patched conics),
 * so that planet's pull is left out of the cruise.
 */
export const SPHERE_OF_INFLUENCE: Partial<Record<BodyKey, number>> = {
  earth: 924000, moon: 924000, mars: 577000, jupiter: 48200000, neptune: 86800000
};

/** Gravity on a craft that is itself too light to move anything. */
function gravity(eph: Ephemeris, r: Vec3, t: number): Vec3 {
  let ax = 0, ay = 0, az = 0;
  for (const key of BODY_KEYS) {
    const p = eph.state(key, t).r;
    const dx = p[0] - r[0], dy = p[1] - r[1], dz = p[2] - r[2];
    const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (d < (SPHERE_OF_INFLUENCE[key] ?? 0)) { continue; }
    const f = BODIES[key].gm / (d * d * d);
    ax += f * dx; ay += f * dy; az += f * dz;
  }
  return [ax, ay, az];
}

/** Flies a craft from time t0 to t1 through the moving solar system (RK4). gravityScale is for solvers only. */
export function fly(eph: Ephemeris, start: State, t0: number, t1: number, maxStep = 21600, thrust?: Thrust,
  gravityScale = 1): State {
  const steps = Math.ceil((t1 - t0) / maxStep);
  if (steps <= 0) { return start; }
  const h = (t1 - t0) / steps;
  const pull = (r: Vec3, t: number) => gravityScale === 1 ? gravity(eph, r, t) : scale(gravity(eph, r, t), gravityScale);
  const acc = (r: Vec3, t: number) => thrust ? add(pull(r, t), thrust(t)) : pull(r, t);
  let { r, v } = start;
  for (let i = 0; i < steps; i++) {
    const t = t0 + i * h;
    const a1 = acc(r, t);
    const v2 = add(v, scale(a1, h / 2)), a2 = acc(add(r, scale(v, h / 2)), t + h / 2);
    const v3 = add(v, scale(a2, h / 2)), a3 = acc(add(r, scale(v2, h / 2)), t + h / 2);
    const v4 = add(v, scale(a3, h)), a4 = acc(add(r, scale(v3, h)), t + h);
    r = add(r, scale(add(add(v, scale(add(v2, v3), 2)), v4), h / 6));
    v = add(v, scale(add(add(a1, scale(add(a2, a3), 2)), a4), h / 6));
  }
  return { r, v };
}

/** Two-body velocity (barycentric) that would reach `aim` at time t1. */
export function aimVelocity(eph: Ephemeris, r: Vec3, t0: number, t1: number, aim: Vec3): Vec3 | null {
  const sun0 = eph.state('sun', t0), sun1 = eph.state('sun', t1);
  const solution = lambert(sub(r, sun0.r), sub(aim, sun1.r), t1 - t0, GM_SUN);
  return solution && add(solution.v1, sun0.v);
}

/**
 * The correction function: the velocity a craft at `state` needs now to meet `target` at t1.
 * Lambert ignores the pull of the planets, so the leftover miss of a full simulated
 * flight is used to shift the aim point until the craft arrives.
 */
export function correctCourse(eph: Ephemeris, state: State, t0: number, t1: number, target: BodyKey,
  toleranceKm = 1000): { v: Vec3; missKm: number } {
  const goal = eph.state(target, t1).r;
  // Trips of many years can be simulated in longer steps.
  const step = Math.min(86400, Math.max(21600, (t1 - t0) / 2000));
  let aim = goal, best = { v: state.v, missKm: Infinity };
  for (let i = 0; i < 8 && best.missKm > toleranceKm; i++) {
    const v = aimVelocity(eph, state.r, t0, t1, aim);
    if (!v) { break; }
    const miss = sub(fly(eph, { r: state.r, v }, t0, t1, step).r, goal);
    if (norm(miss) >= best.missKm) { break; }
    best = { v, missKm: norm(miss) };
    aim = sub(aim, miss);
  }
  return best;
}
