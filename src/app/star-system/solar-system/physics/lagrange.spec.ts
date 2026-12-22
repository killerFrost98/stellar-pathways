import { AU_KM, BODIES, DAY, GM_SUN } from './bodies';
import { Ephemeris, State } from './ephemeris';
import { LagrangeKey, lagrangeStates, normalizedPoints } from './lagrange';
import { Simulation } from './simulation';
import { fly } from './spacecraft';
import { START } from './testing/start-state';
import { add, distance, norm, scale, sub } from './vec3';

const MU = (BODIES.earth.gm + BODIES.moon.gm) / (GM_SUN + BODIES.earth.gm + BODIES.moon.gm);

describe('Lagrange points', () => {
  const sim = new Simulation(START);
  const eph = new Ephemeris(sim.bodies, sim.timeMs);
  const pairAt = (t: number): [State & { gm: number }, State & { gm: number }] => {
    const earth = eph.state('earth', t), moon = eph.state('moon', t);
    const e = BODIES.earth.gm, m = BODIES.moon.gm, w = m / (e + m);
    const mix = (a: State['r'], b: State['r']) => add(scale(a, 1 - w), scale(b, w));
    return [{ ...eph.state('sun', t), gm: GM_SUN }, { r: mix(earth.r, moon.r), v: mix(earth.v, moon.v), gm: e + m }];
  };
  const at = (key: LagrangeKey, t: number) => lagrangeStates(...pairAt(t))[key];

  it('puts L1 and L2 about 1.5 million km from Earth', () => {
    const p = normalizedPoints(MU);
    // Published ratios for the Sun and the Earth-Moon pair.
    expect(1 - MU - p.l1[0]).toBeCloseTo(0.010011, 5);
    expect(p.l2[0] - 1 + MU).toBeCloseTo(0.010078, 5);
    expect(p.l3[0]).toBeCloseTo(-1, 4);
  });

  it('balances the forces at every point', () => {
    for (const [x, y] of Object.values(normalizedPoints(MU))) {
      const d1 = Math.hypot(x + MU, y) ** 3, d2 = Math.hypot(x - 1 + MU, y) ** 3;
      expect(x - (1 - MU) * (x + MU) / d1 - MU * (x - 1 + MU) / d2).toBeCloseTo(0, 9);
      expect(y - (1 - MU) * y / d1 - MU * y / d2).toBeCloseTo(0, 9);
    }
  });

  it('keeps the satellites in place relative to the Sun and Earth for ten years', () => {
    for (let t = 0; t < 3650 * DAY; t += 73 * DAY) {
      const [sun, earth] = pairAt(t), s = lagrangeStates(sun, earth), d = distance(sun.r, earth.r);
      expect(distance(s.l1.r, earth.r) / d).toBeCloseTo(0.010011, 4);
      expect(distance(s.l2.r, earth.r) / d).toBeCloseTo(0.010078, 4);
      expect(distance(s.l4.r, earth.r) / d).toBeCloseTo(1, 6);
      expect(distance(s.l5.r, sun.r) / d).toBeCloseTo(1, 6);
      // L4 leads Earth along its orbit.
      expect(sub(s.l4.r, sun.r).reduce((sum, x, i) => sum + x * (earth.v[i] - sun.v[i]), 0)).toBeGreaterThan(0);
    }
  });

  it('gives velocities that match the motion of the points', () => {
    for (const key of ['l1', 'l4'] as const) {
      const moved = scale(sub(at(key, DAY * 10 + 600).r, at(key, DAY * 10 - 600).r), 1 / 1200);
      expect(norm(sub(moved, at(key, DAY * 10).v))).withContext(key).toBeLessThan(0.02);
    }
  });

  it('shows why station keeping is needed: a free craft stays near L4 but leaves L2', () => {
    const drift = (key: LagrangeKey, days: number) =>
      distance(fly(eph, at(key, 0), 0, days * DAY, DAY).r, at(key, days * DAY).r);
    expect(drift('l4', 3650)).toBeLessThan(0.25 * AU_KM);
    expect(drift('l2', 365)).toBeGreaterThan(1.5e6);
  });
});
