import { add, cross, dot, norm, scale, sub, unit, Vec3 } from './vec3';

export const OBLIQUITY = 23.4392911 * Math.PI / 180;

/** Greenwich sidereal angle in radians: how far Earth has turned from the vernal equinox. */
export function siderealAngle(timeMs: number): number {
  const days = timeMs / 86400000 + 2440587.5 - 2451545.0;
  const turns = (280.46061837 + 360.98564736629 * days) / 360;
  return (turns - Math.floor(turns)) * 2 * Math.PI;
}

/** Points around the osculating ellipse of a bound orbit; r and v are relative to the central body. */
export function ellipsePoints(r: Vec3, v: Vec3, gm: number, count: number): Vec3[] {
  const h = cross(r, v);
  const eVec = sub(scale(cross(v, h), 1 / gm), unit(r));
  const e = norm(eVec);
  const a = 1 / (2 / norm(r) - dot(v, v) / gm);
  const p = unit(e > 1e-9 ? eVec : r);
  const q = unit(cross(h, p));
  const b = a * Math.sqrt(1 - e * e);
  return Array.from({ length: count }, (_, i) => {
    const E = 2 * Math.PI * i / count;
    return add(scale(p, a * (Math.cos(E) - e)), scale(q, b * Math.sin(E)));
  });
}
