import { describe, expect, it } from 'vitest';
import {
  cwnAttackBonus,
  cwnFirstLevelHp,
  cwnTraumaTarget,
} from '../../../src/rules/cwn/operator.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';

describe('operators (CWN 1.7.1, 1.7.2, 1.5.2)', () => {
  it('rolls 1d6 plus Con for hit points, at least 1, +2 with Hard To Kill', () => {
    expect(cwnFirstLevelHp(scriptedRng([4]), 1, false)).toBe(5);
    expect(cwnFirstLevelHp(scriptedRng([1]), -2, false)).toBe(1);
    expect(cwnFirstLevelHp(scriptedRng([4]), 0, true)).toBe(6);
  });

  it('gives half the level as attack bonus, or the whole level with On Target', () => {
    expect(cwnAttackBonus(1, false)).toBe(0);
    expect(cwnAttackBonus(5, false)).toBe(2);
    expect(cwnAttackBonus(1, true)).toBe(1);
  });

  it('starts the Trauma Target at 6, or 7 with Hard To Kill, plus armor', () => {
    expect(cwnTraumaTarget(false, 0)).toBe(6);
    expect(cwnTraumaTarget(true, 1)).toBe(8);
  });
});
