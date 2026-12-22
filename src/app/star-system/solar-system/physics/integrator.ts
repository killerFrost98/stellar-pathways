import { Vec3 } from './vec3';

/** A gravitating body: barycentric J2000 ecliptic position (km) and velocity (km/s). */
export interface Body {
  key: string;
  gm: number;
  r: Vec3;
  v: Vec3;
}

/** Longest step (s) that keeps the Moon and Mercury accurate over years. */
export const MAX_STEP = 3600;

/** Mutual Newtonian accelerations, written to `out` as [ax, ay, az, ax, ...]. */
function accelerations(pos: Float64Array, gm: Float64Array, out: Float64Array): void {
  out.fill(0);
  const n = gm.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = 3 * i, b = 3 * j;
      const dx = pos[b] - pos[a], dy = pos[b + 1] - pos[a + 1], dz = pos[b + 2] - pos[a + 2];
      const d2 = dx * dx + dy * dy + dz * dz;
      const inv = 1 / (d2 * Math.sqrt(d2));
      const fi = gm[j] * inv, fj = gm[i] * inv;
      out[a] += fi * dx; out[a + 1] += fi * dy; out[a + 2] += fi * dz;
      out[b] -= fj * dx; out[b + 1] -= fj * dy; out[b + 2] -= fj * dz;
    }
  }
}

/**
 * Advances the bodies in place by dt seconds (either sign) with classical RK4.
 * dt is split into steps of at most maxStep, so accuracy does not depend on the frame rate.
 */
export function advance(bodies: Body[], dt: number, maxStep = MAX_STEP): void {
  if (dt === 0) { return; }
  const steps = Math.ceil(Math.abs(dt) / maxStep);
  const h = dt / steps;
  const n = bodies.length * 3;
  const gm = Float64Array.from(bodies, b => b.gm);
  const p = new Float64Array(n), v = new Float64Array(n);
  bodies.forEach((b, i) => { p.set(b.r, 3 * i); v.set(b.v, 3 * i); });

  const q = new Float64Array(n);
  const v2 = new Float64Array(n), v3 = new Float64Array(n), v4 = new Float64Array(n);
  const a1 = new Float64Array(n), a2 = new Float64Array(n), a3 = new Float64Array(n), a4 = new Float64Array(n);

  for (let s = 0; s < steps; s++) {
    accelerations(p, gm, a1);
    for (let i = 0; i < n; i++) { q[i] = p[i] + v[i] * h / 2; v2[i] = v[i] + a1[i] * h / 2; }
    accelerations(q, gm, a2);
    for (let i = 0; i < n; i++) { q[i] = p[i] + v2[i] * h / 2; v3[i] = v[i] + a2[i] * h / 2; }
    accelerations(q, gm, a3);
    for (let i = 0; i < n; i++) { q[i] = p[i] + v3[i] * h; v4[i] = v[i] + a3[i] * h; }
    accelerations(q, gm, a4);
    for (let i = 0; i < n; i++) {
      p[i] += h / 6 * (v[i] + 2 * v2[i] + 2 * v3[i] + v4[i]);
      v[i] += h / 6 * (a1[i] + 2 * a2[i] + 2 * a3[i] + a4[i]);
    }
  }
  bodies.forEach((b, i) => {
    b.r = [p[3 * i], p[3 * i + 1], p[3 * i + 2]];
    b.v = [v[3 * i], v[3 * i + 1], v[3 * i + 2]];
  });
}
