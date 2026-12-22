import { BODIES, DAY } from './bodies';
import { Ephemeris } from './ephemeris';
import { assistCost, AssistPlan, evaluateAssist, flyby, planGravityAssist, YEAR } from './gravity-assist';
import { Mission } from './mission';
import { Simulation } from './simulation';
import { START } from './testing/start-state';
import { searchTransfer } from './transfers';

describe('flyby', () => {
  it('turns a craft by the textbook hyperbola angle without fuel', () => {
    const v = 10, periapsis = 5 * BODIES.jupiter.radiusKm;
    const turn = 2 * Math.asin(1 / (1 + periapsis * v * v / BODIES.jupiter.gm));
    const pass = flyby([v, 0, 0], [v * Math.cos(turn), v * Math.sin(turn), 0], 'jupiter')!;
    expect(pass.periapsis / periapsis).toBeCloseTo(1, 6);
    expect(pass.burn).toBeCloseTo(0, 9);
  });

  it('refuses turns that would need to pass through the planet', () => {
    expect(flyby([20, 0, 0], [-20, 0, 0], 'jupiter')).toBeNull();
    expect(flyby([10, 0, 0], [0, 10, 0], 'mars')).toBeNull();
  });
});

describe('Neptune by way of Jupiter', () => {
  const sim = new Simulation(START), eph = new Ephemeris(sim.bodies, sim.timeMs);
  const plan = planGravityAssist(eph, 0)!;

  it('finds a trip as good as an exhaustive search around the same window', () => {
    let best: AssistPlan | null = null;
    for (let day = 600; day < 1700; day += 10) {
      for (let a = 1; a <= 3.5; a += 0.1) {
        for (let b = 4; b <= 12; b += 0.4) {
          const t = day * DAY, found = evaluateAssist(eph, 'jupiter', 'neptune', t, t + a * YEAR, t + (a + b) * YEAR);
          if (found && (!best || assistCost(found) < assistCost(best))) { best = found; }
        }
      }
    }
    expect(assistCost(plan)).toBeLessThanOrEqual(assistCost(best!));
  });

  it('gives the same plan every time', () => {
    expect(planGravityAssist(eph, 0)).toEqual(plan);
  });

  it('needs far less fuel than flying direct in the same time', () => {
    const direct = searchTransfer(eph, 'neptune',
      { departure: [0, 400 * DAY], flight: [6 * YEAR, plan.arrival - plan.departure] }, t => t.launchBurn)!;
    expect(direct.launchBurn - plan.launchBurn - plan.flybyBurn).toBeGreaterThan(2);
    expect(plan.gain).toBeGreaterThan(5);
  });

  it('flies the whole trip and arrives', () => {
    const mission = new Mission('Neptune', 'neptune', plan, eph, { flyby: { planet: 'jupiter', time: plan.flyby } });
    for (let t = plan.departure - DAY; mission.phase === 'waiting' || mission.phase === 'cruise'; t += 30 * DAY) { mission.advanceTo(t); }
    expect(mission.phase).toBe('arrived');
    expect(mission.flybyResult!.periapsis).toBeGreaterThan(BODIES.jupiter.radiusKm);
    expect(mission.flybyResult!.burn).toBeLessThan(0.5);
    expect(mission.correctionBurns.reduce((a, b) => a + b)).toBeLessThan(0.1);
    console.log('nep', mission.missKm, mission.flybyResult, mission.correctionBurns);
  });
});
