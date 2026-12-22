import { BODIES, BODY_KEYS, BodyKey } from './bodies';
import { advance, Body } from './integrator';
import { LagrangeKey, lagrangeStates } from './lagrange';
import { State } from './ephemeris';
import { add, scale, Vec3 } from './vec3';

/** Contents of assets/solar-system/positions/positions.json (see scripts/update-positions.mjs). */
export interface StartState {
  source: string;
  epoch: string;
  bodies: Record<BodyKey, { r: number[]; v: number[] }>;
}

/** The N-body solar system together with the date it represents. */
export class Simulation {
  readonly bodies: Body[];
  /** Simulated date, ms since the Unix epoch. */
  timeMs: number;

  constructor(start: StartState) {
    this.timeMs = Date.parse(start.epoch);
    this.bodies = BODY_KEYS.map(key => ({
      key,
      gm: BODIES[key].gm,
      r: [...start.bodies[key].r] as Vec3,
      v: [...start.bodies[key].v] as Vec3
    }));
  }

  get date(): Date { return new Date(this.timeMs); }

  body(key: BodyKey): Body { return this.bodies[BODY_KEYS.indexOf(key)]; }

  /** Station-keeping satellites at the Lagrange points of the Sun and the Earth-Moon pair. */
  lagrangeSatellites(): Record<LagrangeKey, State> {
    const earth = this.body('earth'), moon = this.body('moon'), gm = earth.gm + moon.gm;
    const mix = (a: Vec3, b: Vec3) => add(scale(a, earth.gm / gm), scale(b, moon.gm / gm));
    return lagrangeStates(this.body('sun'), { gm, r: mix(earth.r, moon.r), v: mix(earth.v, moon.v) });
  }

  advance(seconds: number): void {
    advance(this.bodies, seconds);
    this.timeMs += seconds * 1000;
  }

  advanceTo(date: Date): void { this.advance((date.getTime() - this.timeMs) / 1000); }
}
