import { BODY_KEYS, BodyKey, DAY } from './bodies';
import { advance, Body } from './integrator';
import { Vec3 } from './vec3';

export interface State { r: Vec3; v: Vec3; }

/** Six hours resolves the Moon's orbit well enough for planning. */
const PLANNING_STEP = 21600;

/**
 * Where every body will be, from the simulation's own physics.
 * Samples are computed once per day on demand and interpolated with cubic Hermite curves.
 * Times are seconds since the state the ephemeris was created from.
 */
export class Ephemeris {
  private readonly samples: Float64Array[] = [];
  private readonly head: Body[];

  constructor(bodies: Body[], readonly startMs: number) {
    this.head = bodies.map(b => ({ ...b }));
    this.record();
  }

  state(key: BodyKey, t: number): State {
    if (t < 0) { throw new RangeError('The ephemeris does not cover times before its start.'); }
    const i = Math.floor(t / DAY);
    while (this.samples.length < i + 2) { advance(this.head, DAY, PLANNING_STEP); this.record(); }
    const a = this.samples[i], b = this.samples[i + 1], o = BODY_KEYS.indexOf(key) * 6;
    const s = t / DAY - i, s2 = s * s, s3 = s2 * s;
    const h00 = 2 * s3 - 3 * s2 + 1, h10 = (s3 - 2 * s2 + s) * DAY, h01 = 3 * s2 - 2 * s3, h11 = (s3 - s2) * DAY;
    const d00 = (6 * s2 - 6 * s) / DAY, d10 = 3 * s2 - 4 * s + 1, d11 = 3 * s2 - 2 * s;
    const r: Vec3 = [0, 0, 0], v: Vec3 = [0, 0, 0];
    for (let k = 0; k < 3; k++) {
      const p0 = a[o + k], v0 = a[o + 3 + k], p1 = b[o + k], v1 = b[o + 3 + k];
      r[k] = h00 * p0 + h10 * v0 + h01 * p1 + h11 * v1;
      v[k] = d00 * (p0 - p1) + d10 * v0 + d11 * v1;
    }
    return { r, v };
  }

  private record(): void {
    const sample = new Float64Array(this.head.length * 6);
    this.head.forEach((b, i) => { sample.set(b.r, i * 6); sample.set(b.v, i * 6 + 3); });
    this.samples.push(sample);
  }
}
