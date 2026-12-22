import { BODIES, BODY_KEYS, BodyKey, GM_SUN } from './bodies';
import { ellipsePoints, siderealAngle } from './orbit';
import { Simulation } from './simulation';
import { DE421 } from './testing/de421';
import { START } from './testing/start-state';
import { distance, dot, norm, sub, Vec3 } from './vec3';

const DAY = 86400;
const errorKm = (sim: Simulation, days: number, key: BodyKey) => distance(sim.body(key).r, DE421[days][key]);

describe('Simulation against JPL DE421', () => {
  it('starts every planet within 3000 km of its real position', () => {
    const sim = new Simulation(START);
    for (const key of BODY_KEYS.filter(k => !['uranus', 'neptune', 'pluto'].includes(k))) {
      expect(errorKm(sim, 0, key)).withContext(key).toBeLessThan(3000);
    }
    // DE421 (2008) itself is less certain here; stay within 0.0002 of the distance to the Sun.
    for (const key of ['uranus', 'neptune', 'pluto'] as const) {
      expect(errorKm(sim, 0, key) / norm(sim.body(key).r)).withContext(key).toBeLessThan(2e-4);
    }
  });

  it('keeps Mercury to Saturn accurate after five years', () => {
    const sim = new Simulation(START);
    sim.advance(1826 * DAY);
    for (const key of ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn'] as const) {
      expect(errorKm(sim, 1826, key) / norm(sim.body(key).r)).withContext(key).toBeLessThan(2e-4);
    }
    const moon = distance(sim.body('moon').r, sim.body('earth').r);
    expect(moon).toBeGreaterThan(350000);
    expect(moon).toBeLessThan(410000);
  });

  it('gives the same answer at 60 and at 2 frames per second', () => {
    const run = (fps: number) => {
      const sim = new Simulation(START);
      for (let i = 0; i < 20 * fps; i++) { sim.advance(18.2625 * DAY / fps); }
      return sim;
    };
    const fast = run(60), slow = run(2);
    for (const key of BODY_KEYS) {
      expect(distance(fast.body(key).r, slow.body(key).r)).withContext(key).toBeLessThan(500);
    }
  });

  it('conserves energy', () => {
    const energy = (s: Simulation) => s.bodies.reduce((sum, b, i) => sum + b.gm * dot(b.v, b.v) / 2
      - s.bodies.slice(i + 1).reduce((u, c) => u + b.gm * c.gm / distance(b.r, c.r), 0), 0);
    const sim = new Simulation(START);
    const before = energy(sim);
    sim.advance(3650 * DAY);
    expect(Math.abs(energy(sim) / before - 1)).toBeLessThan(1e-9);
  });

  it('moves the date with the planets, forwards and backwards', () => {
    const sim = new Simulation(START);
    const r = sim.body('mercury').r;
    sim.advanceTo(new Date(sim.timeMs + 40 * DAY * 1000));
    expect(errorKm(sim, 30, 'mercury')).toBeGreaterThan(1e7);
    sim.advanceTo(new Date(START.epoch));
    expect(distance(sim.body('mercury').r, r)).toBeLessThan(10);
  });
});

describe('orbit helpers', () => {
  it('points Greenwich at the Sun at noon and away from it at midnight', () => {
    const sim = new Simulation(START); // midnight UTC, December solstice
    const toSun = sub(sim.body('sun').r, sim.body('earth').r);
    const sunAngle = Math.atan2(toSun[1], toSun[0]);
    const offset = Math.cos(siderealAngle(sim.timeMs) - sunAngle);
    expect(offset).toBeLessThan(-0.999);
    expect(Math.cos(siderealAngle(sim.timeMs + 12 * 3600e3) - sunAngle)).toBeGreaterThan(0.999);
  });

  it('draws an ellipse that passes through the planet', () => {
    const sim = new Simulation(START);
    const sun = sim.body('sun');
    for (const key of ['mercury', 'mars', 'pluto'] as const) {
      const r = sub(sim.body(key).r, sun.r), v = sub(sim.body(key).v, sun.v);
      const points = ellipsePoints(r, v, GM_SUN + BODIES[key].gm, 4000);
      const nearest = Math.min(...points.map(p => distance(p as Vec3, r)));
      expect(nearest / norm(r)).withContext(key).toBeLessThan(2e-3);
    }
  });
});
