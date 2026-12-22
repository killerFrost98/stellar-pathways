import { AU_KM, BodyKey, DAY } from './bodies';
import { Ephemeris, State } from './ephemeris';
import { fly, Thrust } from './spacecraft';
import { add, distance, scale, sub, unit, Vec3 } from './vec3';

/** 0.05 m/s^2, about 0.005 g. Far beyond today's engines for a whole trip; a "torch ship". */
export const TORCH_ACCELERATION = 5e-5;

export interface PoweredFlight {
  departure: number;
  arrival: number;
  thrust: Thrust;
  /** Total speed change delivered by the engine, km/s. */
  deltaV: number;
}

/** Full thrust along start + rate * progress: this points forwards, swings round near the middle, then brakes. */
function steering(params: number[], departure: number, acceleration: number): Thrust {
  const a = params.slice(0, 3) as Vec3, b = params.slice(3, 6) as Vec3, flight = params[6] * DAY;
  return t => scale(unit(add(a, scale(b, (t - departure) / flight))), acceleration);
}

/** Solves the square system m x = y by Gaussian elimination with pivoting. */
function solve(m: number[][], y: number[]): number[] {
  const n = y.length, a = m.map((row, i) => [...row, y[i]]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) { if (Math.abs(a[r][c]) > Math.abs(a[p][c])) { p = r; } }
    [a[c], a[p]] = [a[p], a[c]];
    for (let r = c + 1; r < n; r++) {
      const f = a[r][c] / a[c][c];
      for (let k = c; k <= n; k++) { a[r][k] -= f * a[c][k]; }
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    x[r] = (a[r][n] - a[r].slice(r + 1, n).reduce((s, v, k) => s + v * x[r + 1 + k], 0)) / a[r][r];
  }
  return x;
}

const size = (e: number[]) => Math.sqrt(e.reduce((sum, x) => sum + x * x, 0));

/** Routes that dive closer to the Sun than this are rejected, km. */
const CLOSEST_TO_SUN = 0.3 * AU_KM;

/**
 * Powered trip that leaves with Earth's velocity and arrives matching the target's.
 * The engine never throttles: it is "bang-bang", full power one way and then full power the other.
 *
 * Without gravity the answer is a straight line with a flip half way. Starting from that,
 * gravity and the planets' velocities are switched on in stages, re-solving the steering and
 * flight time with Newton's method each time. Returns null when no safe route is found.
 */
export function planPoweredFlight(eph: Ephemeris, target: BodyKey, departure: number,
  acceleration = TORCH_ACCELERATION): PoweredFlight | null {
  const start = eph.state('earth', departure);
  let days = 0;
  for (let i = 0; i < 30; i++) {
    days = 2 * Math.sqrt(distance(start.r, eph.state(target, departure + days * DAY).r) / acceleration) / DAY;
  }
  const path = unit(sub(eph.state(target, departure + days * DAY).r, start.r));

  /** Miss in position and velocity, scaled to be of order one. `real` runs from 0 (empty space) to 1. */
  const miss = (p: number[], real: number): number[] => {
    const arrival = departure + p[6] * DAY;
    const end = fly(eph, { r: start.r, v: scale(start.v, real) }, departure, arrival, 10800,
      steering(p, departure, acceleration), real);
    const goal = eph.state(target, arrival);
    return [...scale(sub(end.r, goal.r), 1e-7), ...scale(sub(end.v, scale(goal.v, real)), 0.1)];
  };

  const converge = (guess: number[], real: number, tolerance: number): number[] | null => {
    let params = guess, error = miss(params, real);
    for (let i = 0; i < 15; i++) {
      if (size(error) < tolerance) { return params; }
      const jacobian = params.map((_, k) => {
        const h = k === 6 ? 1e-3 : 1e-5;
        const moved = miss(params.map((v, j) => j === k ? v + h : v), real);
        return moved.map((m, j) => (m - error[j]) / h);
      });
      // Seven unknowns and six conditions: take the smallest step that satisfies the linear model.
      const normal = error.map((_, a) => error.map((__, b) => jacobian.reduce((s, column) => s + column[a] * column[b], 0)));
      const weights = solve(normal, error);
      const step = jacobian.map(column => column.reduce((s, v, a) => s + v * weights[a], 0));
      let improved = false;
      for (let damping = 1; damping > 0.05 && !improved; damping /= 2) {
        const next = params.map((x, k) => x - damping * step[k]);
        if (!(next[6] > 1 && next[6] < 400)) { continue; }
        const nextError = miss(next, real);
        if (size(nextError) < size(error)) { params = next; error = nextError; improved = true; }
      }
      if (!improved) { return null; }
    }
    return null;
  };

  let params = [...path, ...scale(path, -2), days], real = 0, stage = 0.25;
  while (real < 1) {
    const next = Math.min(1, real + stage);
    const solved = converge(params, next, next === 1 ? 1e-6 : 1e-2);
    if (solved) { params = solved; real = next; } else { stage /= 2; if (stage < 0.02) { return null; } }
  }

  const flight: PoweredFlight = {
    departure, arrival: departure + params[6] * DAY,
    thrust: steering(params, departure, acceleration), deltaV: acceleration * params[6] * DAY
  };
  return isSafe(eph, start, flight, target) ? flight : null;
}

/** Repeats the flight in finer steps: it must still arrive, and keep clear of the Sun. */
function isSafe(eph: Ephemeris, start: State, flight: PoweredFlight, target: BodyKey): boolean {
  let state = start, t = flight.departure;
  while (t < flight.arrival) {
    const next = Math.min(t + DAY / 2, flight.arrival);
    state = fly(eph, state, t, next, 3600, flight.thrust);
    t = next;
    if (distance(state.r, eph.state('sun', t).r) < CLOSEST_TO_SUN) { return false; }
  }
  return distance(state.r, eph.state(target, t).r) < 10000;
}

/** The first date, from now on, with a safe powered route. */
export function planNextPoweredFlight(eph: Ephemeris, target: BodyKey, now: number): PoweredFlight | null {
  for (let wait = 0; wait <= 400; wait += 20) {
    const flight = planPoweredFlight(eph, target, now + wait * DAY);
    if (flight) { return flight; }
  }
  return null;
}
