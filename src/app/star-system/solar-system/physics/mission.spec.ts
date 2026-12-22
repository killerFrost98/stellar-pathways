import { AU_KM, DAY, GM_SUN } from './bodies';
import { Ephemeris } from './ephemeris';
import { lambert } from './lambert';
import { Mission } from './mission';
import { Simulation } from './simulation';
import { START } from './testing/start-state';
import { DE421 } from './testing/de421';
import { escapeBurn, planHohmannToMars } from './transfers';
import { distance, norm, Vec3 } from './vec3';

const newEphemeris = () => { const sim = new Simulation(START); return new Ephemeris(sim.bodies, sim.timeMs); };

describe('Ephemeris', () => {
  it('agrees with DE421 a year ahead', () => {
    const eph = newEphemeris();
    for (const key of ['earth', 'mars', 'jupiter'] as const) {
      expect(distance(eph.state(key, 365 * DAY).r, DE421[365][key])).withContext(key).toBeLessThan(20000);
    }
  });
});

describe('lambert', () => {
  it('matches the textbook case (Curtis, example 5.2)', () => {
    const path = lambert([5000, 10000, 2100], [-14600, 2500, 7000], 3600, 398600)!;
    const close = (a: Vec3, b: Vec3) => a.forEach((x, i) => expect(x).toBeCloseTo(b[i], 3));
    close(path.v1, [-5.99249, 1.92536, 3.24564]);
    close(path.v2, [-3.31246, -4.19662, -0.385288]);
  });

  it('finds the ideal Hohmann speeds for circular orbits', () => {
    const r1 = AU_KM, r2 = 1.523679 * AU_KM, a = (r1 + r2) / 2;
    const angle = Math.PI * 0.9999;
    const path = lambert([r1, 0, 0], [r2 * Math.cos(angle), r2 * Math.sin(angle), 0], Math.PI * Math.sqrt(a ** 3 / GM_SUN), GM_SUN)!;
    expect(norm(path.v1)).toBeCloseTo(Math.sqrt(GM_SUN * (2 / r1 - 1 / a)), 1);
    expect(norm(path.v1) - Math.sqrt(GM_SUN / r1)).toBeCloseTo(2.94, 1);
  });

  it('refuses impossible requests', () => {
    expect(lambert([1, 0, 0], [2, 0, 0], 1, 1)).toBeNull();
    expect(lambert([1, 0, 0], [0, 1, 0], -1, 1)).toBeNull();
  });
});

describe('Mars mission', () => {
  const eph = newEphemeris();
  const plan = planHohmannToMars(eph, 60 * DAY)!;

  it('plans a realistic flight', () => {
    expect((plan.arrival - plan.departure) / DAY).toBeGreaterThan(180);
    expect((plan.arrival - plan.departure) / DAY).toBeLessThan(360);
    expect(plan.launchBurn).toBeGreaterThan(3.5);
    expect(plan.launchBurn).toBeLessThan(4);
    expect(escapeBurn(2.94)).toBeCloseTo(3.61, 1);
    // The real window: missions to Mars leave around the end of 2028.
    expect(new Date(eph.startMs + plan.departure * 1000).toISOString()).toMatch(/^2028-1[0-2]|^2029-01/);
  });

  const run = (correct: boolean, step: number) => {
    const mission = new Mission('Test', 'mars', plan, eph, correct);
    for (let t = plan.departure - DAY; mission.phase === 'waiting' || mission.phase === 'cruise'; t += step) {
      mission.advanceTo(t);
    }
    return mission;
  };

  it('misses Mars without corrections and says so', () => {
    const mission = run(false, DAY);
    expect(mission.phase).toBe('missed');
    expect(mission.missKm).toBeGreaterThan(20000);
  });

  it('reaches Mars with small corrections at any frame rate', () => {
    for (const step of [0.3 * DAY, 9 * DAY]) {
      const mission = run(true, step);
      expect(mission.phase).toBe('arrived');
      expect(mission.missKm).toBeLessThan(2000);
      expect(mission.correctionBurns.length).toBe(3);
      expect(mission.correctionBurns.reduce((a, b) => a + b)).toBeLessThan(0.02);
    }
  });
});
