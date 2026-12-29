import { describe, expect, it } from 'vitest';
import { cwnHitDamage } from '../../../src/rules/cwn/combat.ts';
import { gangBonus, shieldChance, shieldCheck } from '../../../src/rules/cwn/team.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';

// vendor/cwn-srd/ 2.4.4 Swarm Attack and Screen an Ally; docs/rules-adaptation.md, Chrome Wastes:
// Gang up and Shield a friend.
describe('a gang’s help', () => {
  it('is +2 to hit and +1 damage for each other one, at most +6 and +3', () => {
    expect([0, 1, 3, 5].map(gangBonus)).toEqual([
      { hit: 0, damage: 0 },
      { hit: 2, damage: 1 },
      { hit: 6, damage: 3 },
      { hit: 6, damage: 3 },
    ]);
  });

  it('never takes the damage past the weapon’s usual most', () => {
    const swing = (die: number) =>
      cwnHitDamage(
        scriptedRng([die]),
        {
          ...{ dice: { count: 1, sides: 8, modifier: 1 }, attributeModifier: 0, bonus: 2, help: 3 },
          ...{ trauma: null, traumaTarget: 6, nonLethal: false, shock: null },
        },
        { meleeAc: 10, immune: false, shieldNegates: false },
      ).damage;
    expect([1, 5, 7, 8].map(swing)).toEqual([7, 11, 11, 11]);
  });
});

describe('the check to take a friend’s place', () => {
  it('is 2d6 and a bonus each, and the one shielding wins ties', () => {
    expect(shieldCheck(scriptedRng([3, 3, 3, 2]), 0, [1])).toBe(0);
    expect(shieldCheck(scriptedRng([3, 3, 3, 2]), 0, [0])).toBeNull();
  });

  it('goes to the worst roll of those who win', () => {
    // 7 against 12, 8, 2, and 8 again.
    expect(shieldCheck(scriptedRng([3, 4, 6, 6, 4, 4, 1, 1, 4, 4]), 0, [0, 0, 0, 0])).toBe(1);
  });

  it('has the chance it should, however many there are', () => {
    expect(shieldChance(0, [])).toBe(0);
    expect(shieldChance(20, [0])).toBeCloseTo(0, 10);
    expect(shieldChance(-20, [0])).toBeCloseTo(1, 10);
    const faces = [1, 2, 3, 4, 5, 6];
    const rolls = faces.flatMap((x) => faces.map((y) => [x, y] as const));
    for (const shields of [[2], [0, 3]]) {
      let won = 0;
      const against = shields.length === 1 ? [[]] : rolls.map((r) => [...r]);
      for (const foe of rolls)
        for (const one of rolls)
          for (const two of against)
            won += shieldCheck(scriptedRng([...foe, ...one, ...two]), 1, shields) === null ? 0 : 1;
      expect(shieldChance(1, shields)).toBeCloseTo(won / (36 * 36 * against.length), 10);
    }
  });
});
