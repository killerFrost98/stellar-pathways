import { BODIES, BodyKey, DAY, GM_SUN } from './bodies';
import { Ephemeris } from './ephemeris';
import { lambert } from './lambert';
import { distance, sub } from './vec3';

/** Low parking orbit the rocket leaves from, km above the ground. */
export const PARKING_ALTITUDE = 200;

export interface Transfer {
  departure: number;
  arrival: number;
  /** Speed relative to Earth after escaping it, km/s. */
  departureSpeed: number;
  /** Speed relative to the target on arrival, km/s. */
  arrivalSpeed: number;
  /** Burn needed in low Earth orbit, km/s. */
  launchBurn: number;
}

/** Burn from a circular parking orbit that leaves the planet with the given excess speed. */
export function escapeBurn(excess: number, key: BodyKey = 'earth', altitude = PARKING_ALTITUDE): number {
  const { gm, radiusKm } = BODIES[key];
  const r = radiusKm + altitude;
  return Math.sqrt(excess * excess + 2 * gm / r) - Math.sqrt(gm / r);
}

export function evaluateTransfer(eph: Ephemeris, target: BodyKey, departure: number, arrival: number): Transfer | null {
  const earth = eph.state('earth', departure), planet = eph.state(target, arrival);
  const sun0 = eph.state('sun', departure), sun1 = eph.state('sun', arrival);
  const path = lambert(sub(earth.r, sun0.r), sub(planet.r, sun1.r), arrival - departure, GM_SUN);
  if (!path) { return null; }
  const departureSpeed = distance(path.v1, sub(earth.v, sun0.v));
  return {
    departure, arrival, departureSpeed,
    arrivalSpeed: distance(path.v2, sub(planet.v, sun1.v)),
    launchBurn: escapeBurn(departureSpeed)
  };
}

export interface SearchRange {
  /** Earliest and latest departure, seconds on the ephemeris clock. */
  departure: [number, number];
  /** Shortest and longest flight, seconds. */
  flight: [number, number];
}

/** Scans launch dates and flight times, then zooms in around the best one. */
export function searchTransfer(eph: Ephemeris, target: BodyKey, range: SearchRange,
  cost: (t: Transfer) => number, steps = 60): Transfer | null {
  let best: Transfer | null = null;
  let [d0, d1] = range.departure, [f0, f1] = range.flight;
  for (let round = 0; round < 4; round++) {
    const dd = (d1 - d0) / steps, df = (f1 - f0) / steps;
    for (let i = 0; i <= steps; i++) {
      for (let j = 0; j <= steps; j++) {
        const start = d0 + i * dd;
        const found = evaluateTransfer(eph, target, start, start + f0 + j * df);
        if (found && cost(found) < (best ? cost(best) : Infinity)) { best = found; }
      }
    }
    if (!best) { return null; }
    const flight = best.arrival - best.departure;
    d0 = Math.max(range.departure[0], best.departure - 2 * dd); d1 = Math.min(range.departure[1], best.departure + 2 * dd);
    f0 = Math.max(range.flight[0], flight - 2 * df); f1 = Math.min(range.flight[1], flight + 2 * df);
  }
  return best;
}

/** Earth and Mars line up again about every 780 days, so this always contains a launch window. */
export const MARS_WINDOW = 800 * DAY;

/** The cheapest trip to Mars in the next window: the real-world version of a Hohmann transfer. */
export function planHohmannToMars(eph: Ephemeris, now: number): Transfer | null {
  return searchTransfer(eph, 'mars', { departure: [now, now + MARS_WINDOW], flight: [150 * DAY, 400 * DAY] },
    t => t.departureSpeed + t.arrivalSpeed);
}

/** Fuel limit for the fast trip: launch burn in km/s, against about 3.6 for the cheapest one. */
export const FAST_LAUNCH_BURN = 6;

/** The quickest coasting trip to Mars in the next window that stays within the fuel limit. */
export function planFastToMars(eph: Ephemeris, now: number, budget = FAST_LAUNCH_BURN): Transfer | null {
  return searchTransfer(eph, 'mars', { departure: [now, now + MARS_WINDOW], flight: [40 * DAY, 300 * DAY] },
    t => t.launchBurn <= budget ? t.arrival - t.departure : Infinity, 90);
}
