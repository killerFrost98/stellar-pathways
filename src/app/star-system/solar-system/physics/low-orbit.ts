import { BODIES } from './bodies';
import { OBLIQUITY } from './orbit';
import { Vec3 } from './vec3';

const RAD = Math.PI / 180;
const EARTH_EQUATOR_KM = 6378.137;
/** Strength of Earth's equatorial bulge, which slowly swings low orbits round. */
const J2 = 1.08262668e-3;

/** A circular low Earth orbit, by default like the International Space Station's. */
export class LowOrbit {
  readonly radius: number;
  /** Seconds per revolution. */
  readonly period: number;
  /** Drift of the orbital plane, radians per second. */
  readonly nodeRate: number;
  private readonly rate: number;

  constructor(readonly altitudeKm = 420, private readonly inclination = 51.64 * RAD) {
    this.radius = EARTH_EQUATOR_KM + altitudeKm;
    const n = Math.sqrt(BODIES.earth.gm / this.radius ** 3);
    const bulge = 1.5 * J2 * (EARTH_EQUATOR_KM / this.radius) ** 2 * n;
    this.nodeRate = -bulge * Math.cos(inclination);
    this.rate = n + bulge * (4 * Math.cos(inclination) ** 2 - 1);
    this.period = 2 * Math.PI / this.rate;
  }

  /** Position relative to Earth's centre, km, in the ecliptic frame used by the simulation. */
  position(timeMs: number): Vec3 { return this.point(timeMs, (timeMs / 1000 * this.rate) % (2 * Math.PI)); }

  /** The whole orbit at one moment, for drawing. */
  ring(timeMs: number, count = 128): Vec3[] {
    return Array.from({ length: count }, (_, i) => this.point(timeMs, 2 * Math.PI * i / count));
  }

  private point(timeMs: number, along: number): Vec3 {
    const node = (timeMs / 1000 * this.nodeRate) % (2 * Math.PI);
    const c = Math.cos(along), s = Math.sin(along), ci = Math.cos(this.inclination), si = Math.sin(this.inclination);
    const x = this.radius * (Math.cos(node) * c - Math.sin(node) * s * ci);
    const y = this.radius * (Math.sin(node) * c + Math.cos(node) * s * ci);
    const z = this.radius * s * si;
    // Equator to ecliptic.
    const ce = Math.cos(OBLIQUITY), se = Math.sin(OBLIQUITY);
    return [x, ce * y + se * z, -se * y + ce * z];
  }
}
