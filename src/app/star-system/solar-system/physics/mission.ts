import { BodyKey, DAY } from './bodies';
import { Ephemeris, State } from './ephemeris';
import { correctCourse, fly, Thrust } from './spacecraft';
import { add, distance, Vec3 } from './vec3';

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
  private pending: number[];

  constructor(readonly name: string, readonly target: BodyKey, readonly plan: FlightPlan,
    private readonly eph: Ephemeris, private readonly options: { correct?: boolean; thrust?: Thrust } = {}) {
    const flight = plan.arrival - plan.departure;
    this.pending = options.correct !== false && !options.thrust
      ? [FIRST_CORRECTION, ...LATER_CORRECTIONS.map(f => f * flight)].map(t => plan.departure + t)
      : [];
  }

  /** Moves the mission to time t. Every event happens at its exact time, whatever the frame rate. */
  advanceTo(t: number): void {
    const { departure, arrival } = this.plan;
    if (this.phase === 'waiting' && t >= departure) { this.launch(); }
    while (this.phase === 'cruise') {
      const next = Math.min(t, arrival, this.pending[0] ?? Infinity, this.time + PATH_INTERVAL);
      this.rocket = fly(this.eph, this.rocket!, this.time, next, this.options.thrust ? 3600 : 21600, this.options.thrust);
      this.time = next;
      this.path.push(this.rocket.r);
      if (next === this.pending[0]) { this.pending.shift(); this.correctNow(); continue; }
      if (next === arrival) { this.arrive(); }
      if (next === t) { break; }
    }
  }

  status(t: number): string {
    const date = (s: number) => new Date(this.eph.startMs + s * 1000).toISOString().slice(0, 10);
    const { departure, arrival } = this.plan;
    switch (this.phase) {
      case 'waiting': return `${this.name}: launching ${date(departure)}, arriving ${date(arrival)}`;
      case 'cruise': return `${this.name}: day ${Math.floor((t - departure) / DAY)} of ${Math.round((arrival - departure) / DAY)}`;
      case 'arrived': return `${this.name}: arrived ${date(arrival)}, ${Math.round(this.missKm).toLocaleString('en-US')} km from the aim point`;
      case 'missed': return `${this.name}: missed by ${Math.round(this.missKm).toLocaleString('en-US')} km`;
    }
  }

  private launch(): void {
    const { departure, arrival } = this.plan;
    const earth = this.eph.state('earth', departure);
    this.rocket = this.options.thrust
      ? earth
      : { r: earth.r, v: add(correctCourse(this.eph, earth, departure, arrival, this.target).v, LAUNCH_ERROR) };
    this.time = departure;
    this.path.push(earth.r);
    this.phase = 'cruise';
  }

  private correctNow(): void {
    const { v } = correctCourse(this.eph, this.rocket!, this.time, this.plan.arrival, this.target);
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
