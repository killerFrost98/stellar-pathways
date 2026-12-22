import { State } from './ephemeris';
import { add, cross, norm, scale, sub, unit, Vec3 } from './vec3';

export const LAGRANGE_KEYS = ['l1', 'l2', 'l3', 'l4', 'l5'] as const;
export type LagrangeKey = typeof LAGRANGE_KEYS[number];

/** Positions in the rotating frame: units of the separation, origin at the barycentre, small body at 1 - mu. */
export function normalizedPoints(mu: number): Record<LagrangeKey, [number, number]> {
  // Net pull plus centrifugal force along the axis; zero at a collinear point.
  const force = (x: number) => x - (1 - mu) * (x + mu) / Math.abs(x + mu) ** 3 - mu * (x - 1 + mu) / Math.abs(x - 1 + mu) ** 3;
  const solve = (low: number, high: number) => {
    const rising = force(high) > force(low);
    for (let i = 0; i < 100; i++) {
      const mid = (low + high) / 2;
      if ((force(mid) > 0) === rising) { high = mid; } else { low = mid; }
    }
    return (low + high) / 2;
  };
  const gap = 1e-6, y = Math.sqrt(3) / 2;
  return {
    l1: [solve(0, 1 - mu - gap), 0],
    l2: [solve(1 - mu + gap, 2), 0],
    l3: [solve(-2, -mu - gap), 0],
    l4: [0.5 - mu, y],
    l5: [0.5 - mu, -y]
  };
}

/**
 * States of craft parked at the five Lagrange points of a pair of bodies.
 * L1, L2 and L3 are unstable in nature, and real spacecraft hold them with small burns.
 * Placing the craft on the exact point each frame stands for that station keeping.
 */
export function lagrangeStates(big: State & { gm: number }, small: State & { gm: number }): Record<LagrangeKey, State> {
  const mu = small.gm / (big.gm + small.gm);
  const r = sub(small.r, big.r), v = sub(small.v, big.v);
  const distance = norm(r);
  const x = unit(r), spin = scale(cross(r, v), 1 / (distance * distance)), y = unit(cross(spin, x));
  const stretch = (r[0] * v[0] + r[1] * v[1] + r[2] * v[2]) / (distance * distance);
  const points = normalizedPoints(mu);
  const result = {} as Record<LagrangeKey, State>;
  for (const key of LAGRANGE_KEYS) {
    const [px, py] = points[key];
    const offset: Vec3 = add(scale(x, (px + mu) * distance), scale(y, py * distance));
    result[key] = {
      r: add(big.r, offset),
      v: add(big.v, add(cross(spin, offset), scale(offset, stretch)))
    };
  }
  return result;
}
