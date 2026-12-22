import { BODIES, BodyKey, DAY } from './bodies';
import { Ephemeris, State } from './ephemeris';
import { flyby } from './gravity-assist';
import { correctCourse, fly, Thrust } from './spacecraft';
import { add, distance, sub, Vec3 } from './vec3';

export type MissionPhase = 'waiting' | 'cruise' | 'arrived' | 'missed';

/** Arrival means passing this close to the centre of the target, km. */
export const ARRIVAL_TOLERANCE = 20000;
/** The rocket corrects its course after a few days, then at these fractions of the flight. */
const FIRST_CORRECTION = 5 * DAY;
const LATER_CORRECTIONS = [0.6, 0.95];
/** No engine burn is perfect: the launch is off by this much, km/s. Real launches are similar. */
const LAUNCH_ERROR: Vec3 = [0.003, -0.003, 0.002];

/** Longest gap between points of the drawn path, so it stays smooth at any speed. */
const PATH_INTERVAL = 2 * DAY;

export interface FlightPlan { departure: number; arrival: number; }

export interface MissionOptions {
  correct?: boolean;
  thrust?: Thrust;
  /** A planet to swing past on the way. */
  flyby?: { planet: BodyKey; time: number };
}

/** A rocket flight from Earth to another planet. Times are seconds on the ephemeris clock. */
export class Mission {
  phase: MissionPhase = 'waiting';
  rocket?: State;
  /** Closest approach at the end of the flight, km. */
  missKm = Infinity;
  /** Speed relative to the target on arrival, km/s. */
  arrivalSpeed = Infinity;
  /** Speed changes made during cruise, km/s. */
  correctionBurns: number[] = [];
  /** Simulated path, for drawing. */
  readonly path: Vec3[] = [];
  private time = 0;
  private pending: number[] = [];
  private readonly legs: { target: BodyKey; arrival: number }[];
  /** Closest approach to the flyby planet (km from its centre) and the burn made there (km/s). */
  flybyResult?: { periapsis: number; burn: number };

  constructor(readonly name: string, readonly target: BodyKey, readonly plan: FlightPlan,
    private readonly eph: Ephemeris, private readonly options: MissionOptions = {}) {
    const { flyby } = options;
    this.legs = [...(flyby ? [{ target: flyby.planet, arrival: flyby.time }] : []), { target, arrival: plan.arrival }];
  }

  /** Moves the mission to time t. Every event happens at its exact time, whatever the frame rate. */
  advanceTo(t: number): void {
    if (this.phase === 'waiting' && t >= this.plan.departure) { this.launch(); }
    while (this.phase === 'cruise') {
      const legEnd = this.legs[0].arrival;
      const next = Math.min(t, legEnd, this.pending[0] ?? Infinity, this.time + PATH_INTERVAL);
      this.rocket = fly(this.eph, this.rocket!, this.time, next, this.options.thrust ? 3600 : 21600, this.options.thrust);
      this.time = next;
      this.path.push(this.rocket.r);
      if (next === this.pending[0]) { this.pending.shift(); this.correctNow(); }
      if (next === legEnd) { if (this.legs.length > 1) { this.swingBy(); } else { this.arrive(); } }
      if (next === t) { break; }
    }
  }

  status(t: number): string {
    const date = (s: number) => new Date(this.eph.startMs + s * 1000).toISOString().slice(0, 10);
    const { departure, arrival } = this.plan;
    switch (this.phase) {
      case 'waiting': return `${this.name}: launching ${date(departure)}, arriving ${date(arrival)}`;
      case 'cruise': {
        const next = this.legs.length > 1 ? `, passing ${BODIES[this.legs[0].target].name} ${date(this.legs[0].arrival)}` : '';
        return `${this.name}: day ${Math.floor((t - departure) / DAY)} of ${Math.round((arrival - departure) / DAY)}${next}`;
      }
      case 'arrived': return `${this.name}: arrived ${date(arrival)}, ${Math.round(this.missKm).toLocaleString('en-US')} km from the aim point`;
      case 'missed': return Number.isFinite(this.missKm)
        ? `${this.name}: missed by ${Math.round(this.missKm).toLocaleString('en-US')} km`
        : `${this.name}: the flyby could not turn the rocket far enough`;
    }
  }

  private launch(): void {
    const { departure } = this.plan, { target, arrival } = this.legs[0];
    const earth = this.eph.state('earth', departure);
    this.rocket = this.options.thrust
      ? earth
      : { r: earth.r, v: add(correctCourse(this.eph, earth, departure, arrival, target).v, LAUNCH_ERROR) };
    this.time = departure;
    this.path.push(earth.r);
    this.phase = 'cruise';
    this.scheduleCorrections();
  }

  private scheduleCorrections(): void {
    if (this.options.correct === false || this.options.thrust) { return; }
    const flight = this.legs[0].arrival - this.time;
    this.pending = [FIRST_CORRECTION, ...LATER_CORRECTIONS.map(f => f * flight)].map(t => this.time + t);
  }

  /**
   * Seen from the whole solar system a flyby is a sudden change of direction, so the bend is applied
   * at the moment of closest approach, after checking that the planet's gravity can provide it.
   */
  private swingBy(): void {
    const { target: planet } = this.legs.shift()!;
    const { target, arrival } = this.legs[0];
    const planetSpeed = this.eph.state(planet, this.time).v;
    const { v } = correctCourse(this.eph, this.rocket!, this.time, arrival, target);
    const pass = flyby(sub(this.rocket!.v, planetSpeed), sub(v, planetSpeed), planet);
    if (!pass) { this.missKm = Infinity; this.phase = 'missed'; return; }
    this.flybyResult = pass;
    this.rocket = { r: this.rocket!.r, v };
    this.scheduleCorrections();
  }

  private correctNow(): void {
    const { target, arrival } = this.legs[0];
    const { v } = correctCourse(this.eph, this.rocket!, this.time, arrival, target);
    this.correctionBurns.push(distance(v, this.rocket!.v));
    this.rocket = { r: this.rocket!.r, v };
  }

  private arrive(): void {
    const target = this.eph.state(this.target, this.plan.arrival);
    this.missKm = distance(this.rocket!.r, target.r);
    this.arrivalSpeed = distance(this.rocket!.v, target.v);
    this.phase = this.missKm <= ARRIVAL_TOLERANCE ? 'arrived' : 'missed';
  }
}
