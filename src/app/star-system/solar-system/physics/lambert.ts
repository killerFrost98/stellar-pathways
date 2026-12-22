import { cross, dot, norm, scale, sub, Vec3 } from './vec3';

/** Stumpff functions. */
function stumpff(z: number): [number, number] {
  if (z > 1e-6) {
    const s = Math.sqrt(z);
    return [(1 - Math.cos(s)) / z, (s - Math.sin(s)) / (s * z)];
  }
  if (z < -1e-6) {
    const s = Math.sqrt(-z);
    return [(Math.cosh(s) - 1) / -z, (Math.sinh(s) - s) / (s * -z)];
  }
  return [1 / 2 - z / 24, 1 / 6 - z / 120];
}

/**
 * Lambert's problem: the velocities that carry a craft from r1 to r2 in exactly `time` seconds
 * around a central body, in the direction the planets travel and in less than one revolution.
 * Universal-variable method with bisection. Returns null when no such orbit exists.
 */
export function lambert(r1: Vec3, r2: Vec3, time: number, gm: number): { v1: Vec3; v2: Vec3 } | null {
  const d1 = norm(r1), d2 = norm(r2);
  const cos = Math.min(1, Math.max(-1, dot(r1, r2) / (d1 * d2)));
  const angle = cross(r1, r2)[2] >= 0 ? Math.acos(cos) : 2 * Math.PI - Math.acos(cos);
  const A = Math.sin(angle) * Math.sqrt(d1 * d2 / (1 - cos));
  if (time <= 0 || Math.abs(A) < 1e-6 * Math.sqrt(d1 * d2)) { return null; }

  const root = Math.sqrt(gm);
  const yOf = (z: number, c: number, s: number) => d1 + d2 + A * (z * s - 1) / Math.sqrt(c);
  // Flight time rises with z; z = 4 pi^2 is one full revolution.
  let low = -400, high = 4 * Math.PI * Math.PI - 1e-9, y = 0;
  for (let i = 0; i < 200; i++) {
    const z = (low + high) / 2;
    const [c, s] = stumpff(z);
    y = yOf(z, c, s);
    const t = y < 0 ? -1 : (Math.pow(y / c, 1.5) * s + A * Math.sqrt(y)) / root;
    if (Math.abs(t - time) < 1e-10 * time) { break; }
    if (t < time) { low = z; } else { high = z; }
    if (high - low < 1e-14 * Math.max(1, Math.abs(z))) { break; }
  }
  if (!(y > 0) || low === -400) { return null; }
  const f = 1 - y / d1, g = A * Math.sqrt(y) / root, gDot = 1 - y / d2;
  return { v1: scale(sub(r2, scale(r1, f)), 1 / g), v2: scale(sub(scale(r2, gDot), r1), 1 / g) };
}
