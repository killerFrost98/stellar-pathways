import { planNextPoweredFlight } from './continuous-thrust';
import { DAY } from './bodies';
import { Ephemeris } from './ephemeris';
import { Mission } from './mission';
import { planFastToMars, planHohmannToMars } from './transfers';

/** Figures shown when comparing trips. */
export interface TripSummary {
  name: string;
  days: number;
  /** Engine work in km/s: the launch burn, or the whole trip for a powered flight. */
  deltaV: number;
  arrivalSpeed: number;
}

export interface PlannedTrip { mission: Mission; summary: TripSummary; }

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
      summary: { name, days: days(transfer), deltaV: transfer.launchBurn, arrivalSpeed: transfer.arrivalSpeed }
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
        summary: { name: this.name, days: days(flight), deltaV: flight.deltaV, arrivalSpeed: 0 }
      };
    }
  }
];
