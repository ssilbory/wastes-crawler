import { describe, expect, it } from 'vitest';
import {
  dollarValue,
  encounterCheck,
  fuelForSteps,
  hexSteps,
  naturalHealing,
  siphonUnits,
  thievesTake,
  weightedPick,
} from '../../../src/rules/cwn/wastes.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';

describe('travel in the wastes', () => {
  const travel = { roadSteps: 1, offroadSteps: 2 };

  it('takes an eighth of a day on a highway, two off it', () => {
    expect(hexSteps(true, travel)).toBe(1);
    expect(hexSteps(false, travel)).toBe(2);
  });

  it('burns a tank over a day of driving', () => {
    expect(fuelForSteps(10, 1, 8)).toBe(1.25);
    expect(fuelForSteps(10, 8, 8)).toBe(10);
  });

  it('siphons a percent of a tank, rounded down', () => {
    expect([2, 5, 10].map((t) => siphonUnits(t, 50))).toEqual([1, 2, 5]);
    expect(siphonUnits(10, 0)).toBe(0);
    expect(siphonUnits(10, 100)).toBe(10);
  });

  it('gives thieves a percent of each, and a guarded rig’s share of that, rounded down', () => {
    const held = { spare: 5, tank: 10, bullets: 31, scrap: 7 };
    const percents = { spare: 100, tank: 50, bullets: 50, scrap: 50 };
    expect(thievesTake(held, percents)).toEqual({ spare: 5, tank: 5, bullets: 15, scrap: 3 });
    expect(thievesTake(held, percents, 50)).toEqual({
      spare: 2.5,
      tank: 2.5,
      bullets: 7,
      scrap: 1,
    });
    const one = { spare: 0, tank: 0, bullets: 1, scrap: 3 };
    expect(thievesTake(one, percents, 50)).toEqual({ spare: 0, tank: 0, bullets: 0, scrap: 0 });
  });

  it('meets something on a 1 in N', () => {
    expect(encounterCheck(scriptedRng([1]), 6)).toBe(true);
    expect(encounterCheck(scriptedRng([2]), 6)).toBe(false);
  });

  it('picks by weight', () => {
    expect(weightedPick(scriptedRng([3]), [3, 1])).toBe(0);
    expect(weightedPick(scriptedRng([4]), [3, 1])).toBe(1);
    expect(() => weightedPick({ ...scriptedRng([5]), int: () => 5 }, [3, 1])).toThrow(/no weights/);
  });

  it('values bullets and scrap in dollars', () => {
    expect(dollarValue({ bullets: 5, scrap: 2 }, { bullet: 1, scrap: 10 })).toBe(25);
  });

  it('heals a level’s worth a night (CWN 2.5.3)', () => {
    expect(naturalHealing(3)).toBe(3);
  });
});
