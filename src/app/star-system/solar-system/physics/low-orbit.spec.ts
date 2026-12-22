import { BODIES } from './bodies';
import { LowOrbit } from './low-orbit';
import { OBLIQUITY } from './orbit';
import { add, distance, dot, norm, scale, sub, Vec3 } from './vec3';

describe('LowOrbit', () => {
  const orbit = new LowOrbit(), start = Date.UTC(2026, 11, 22);

  it('circles Earth about 15.5 times a day, like the ISS', () => {
    expect(86400 / orbit.period).toBeGreaterThan(15.4);
    expect(86400 / orbit.period).toBeLessThan(15.6);
    expect(distance(orbit.position(start), orbit.position(start + orbit.period * 1000))).toBeLessThan(60);
  });

  it('stays at its altitude and reaches 51.6 degrees latitude', () => {
    const pole: Vec3 = [0, Math.sin(OBLIQUITY), Math.cos(OBLIQUITY)];
    let highest = 0;
    for (let s = 0; s < orbit.period; s += 10) {
      const r = orbit.position(start + s * 1000);
      expect(norm(r)).toBeCloseTo(6798.137, 3);
      highest = Math.max(highest, Math.asin(dot(r, pole) / norm(r)) * 180 / Math.PI);
    }
    expect(highest).toBeCloseTo(51.64, 1);
  });

  it('accelerates as gravity demands', () => {
    const at = (s: number) => orbit.position(start + s * 1000);
    const a = scale(add(sub(at(1), at(0)), sub(at(-1), at(0))), 1);
    expect(norm(a) / (BODIES.earth.gm / orbit.radius ** 2)).toBeCloseTo(1, 1);
    expect(dot(a, at(0))).toBeLessThan(0);
  });

  it('has a plane that drifts west about 5 degrees a day', () => {
    expect(orbit.nodeRate * 86400 * 180 / Math.PI).toBeCloseTo(-5.0, 0);
  });
});
