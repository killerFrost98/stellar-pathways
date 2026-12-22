import { planNextPoweredFlight } from './continuous-thrust';
import { DAY } from './bodies';
import { Ephemeris } from './ephemeris';
import { planGravityAssist, YEAR } from './gravity-assist';
import { Mission } from './mission';
import { planFastToMars, planHohmannToMars, searchTransfer } from './transfers';

/** Figures shown when comparing trips. */
export interface TripSummary {
  name: string;
  days: number;
  /** Engine work in km/s: the launch burn, or the whole trip for a powered flight. */
  deltaV: number;
  arrivalSpeed: number;
}

export interface PlannedTrip { mission: Mission; rows: TripSummary[]; }

export interface Trip {
  key: string;
  name: string;
  /** Plans the next flight after `now` (seconds on the ephemeris clock), or null if there is none. */
  plan(eph: Ephemeris, now: number): PlannedTrip | null;
}

const days = (plan: { departure: number; arrival: number }) => Math.round((plan.arrival - plan.departure) / DAY);

const coasting = (key: string, name: string, planner: typeof planHohmannToMars): Trip => ({
  key, name,
  plan(eph, now) {
    const transfer = planner(eph, now);
    return transfer && {
      mission: new Mission(name, 'mars', transfer, eph),
      rows: [{ name, days: days(transfer), deltaV: transfer.launchBurn, arrivalSpeed: transfer.arrivalSpeed }]
    };
  }
});

export const TRIPS: Trip[] = [
  coasting('hohmann', 'Mars, Hohmann transfer', planHohmannToMars),
  coasting('fast', 'Mars, fast transfer', (eph, now) => planFastToMars(eph, now)),
  {
    key: 'torch', name: 'Mars, constant thrust',
    plan(eph, now) {
      const flight = planNextPoweredFlight(eph, 'mars', now);
      return flight && {
        mission: new Mission(this.name, 'mars', flight, eph, { thrust: flight.thrust }),
        rows: [{ name: this.name, days: days(flight), deltaV: flight.deltaV, arrivalSpeed: 0 }]
      };
    }
  },
  {
    key: 'neptune', name: 'Neptune via Jupiter',
    plan(eph, now) {
      const assist = planGravityAssist(eph, now);
      if (!assist) { return null; }
      const { flyby, departure, arrival } = assist;
      const rows = [{
        name: this.name, days: days(assist), deltaV: assist.launchBurn + assist.flybyBurn, arrivalSpeed: assist.arrivalSpeed
      }];
      // For comparison: the cheapest direct trip that takes no longer.
      const direct = searchTransfer(eph, 'neptune',
        { departure: [now, now + 400 * DAY], flight: [6 * YEAR, arrival - departure] }, t => t.launchBurn);
      if (direct) {
        rows.push({ name: 'Neptune, direct', days: days(direct), deltaV: direct.launchBurn, arrivalSpeed: direct.arrivalSpeed });
      }
      return { mission: new Mission(this.name, 'neptune', assist, eph, { flyby: { planet: 'jupiter', time: flyby } }), rows };
    }
  }
];
