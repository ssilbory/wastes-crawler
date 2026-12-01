import { describe, expect, it } from 'vitest';
import {
  cwnAid,
  cwnModifier,
  cwnMoraleBreaks,
  cwnNpcCheck,
  cwnNpcSaveTarget,
  cwnPcWinsOpposed,
  cwnReaction,
  cwnSave,
  cwnSaveTarget,
  cwnSkillCheck,
} from '../../../src/rules/cwn/core.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';

describe('cwnModifier (CWN 1.1.2)', () => {
  it('reads the modifier table at each boundary', () => {
    expect([3, 4, 7, 8, 13, 14, 17, 18].map((s) => cwnModifier(s))).toEqual([
      -2, -1, -1, 0, 0, 1, 1, 2,
    ]);
  });

  it('holds bonuses within ±2 unless a higher cap is allowed', () => {
    expect(cwnModifier(18, 1)).toBe(2);
    expect(cwnModifier(18, 1, 3)).toBe(3);
    expect(cwnModifier(3, -1)).toBe(-2);
    expect(cwnModifier(10, 1)).toBe(1);
  });

  it('rejects a missing score', () => {
    expect(() => cwnModifier(Number.NaN)).toThrow(RangeError);
  });
});

describe('saving throws (CWN 2.2.0, 2.2.1)', () => {
  const mods = { str: 1, con: 2, dex: -1, int: 0, wis: 1, cha: -2 };

  it('takes 16 minus level and the better modifier, and none for Luck', () => {
    expect(cwnSaveTarget(1, mods, 'physical')).toBe(13);
    expect(cwnSaveTarget(1, mods, 'evasion')).toBe(15);
    expect(cwnSaveTarget(3, mods, 'mental')).toBe(12);
    expect(cwnSaveTarget(1, mods, 'luck')).toBe(15);
  });

  it('gives NPCs 15 minus half their hit dice, rounded down', () => {
    expect(cwnNpcSaveTarget(3)).toBe(14);
    expect(cwnNpcSaveTarget(1)).toBe(15);
  });

  it('succeeds at or over the target, with natural 1 and 20 overriding', () => {
    expect(cwnSave(scriptedRng([14]), 14).success).toBe(true);
    expect(cwnSave(scriptedRng([13]), 14).success).toBe(false);
    expect(cwnSave(scriptedRng([1]), 2, 10)).toMatchObject({ score: 11, success: false });
    expect(cwnSave(scriptedRng([20]), 30)).toMatchObject({ natural: 20, success: true });
  });
});

describe('skill checks (CWN 2.3.0 to 2.3.4)', () => {
  it('adds skill and attribute, and -1 when untrained', () => {
    expect(cwnSkillCheck(scriptedRng([3, 4]), 1, 1, 9)).toMatchObject({ score: 9, success: true });
    expect(cwnSkillCheck(scriptedRng([3, 4]), null, 0, 7, 0)).toMatchObject({
      score: 6,
      success: false,
    });
    expect(cwnSkillCheck(scriptedRng([3, 4]), 0, 0, 8, 1).score).toBe(8);
  });

  it('rolls NPC checks with their bonus', () => {
    expect(cwnNpcCheck(scriptedRng([2, 2]), 2, 6)).toMatchObject({ dice: [2, 2], success: true });
  });

  it('caps aid at +1 and gives PCs ties', () => {
    expect(cwnAid([true, true])).toBe(1);
    expect(cwnAid([false])).toBe(0);
    expect(cwnPcWinsOpposed(8, 8)).toBe(true);
    expect(cwnPcWinsOpposed(7, 8)).toBe(false);
  });
});

describe('reactions and morale (CWN 5.1.0, 5.2.0)', () => {
  it('reads the reaction table with the Charisma modifier', () => {
    const r = (a: number, b: number, mod = 0) => cwnReaction(scriptedRng([a, b]), mod).reaction;
    expect(r(1, 1)).toBe('violent');
    expect(r(2, 3)).toBe('hostile');
    expect(r(3, 3)).toBe('neutral');
    expect(r(4, 4, 1)).toBe('friendly');
    expect(r(6, 6)).toBe('helpful');
    expect(cwnReaction(scriptedRng([1, 1]), -1).roll).toBe(1);
  });

  it('breaks on a roll equal to or above the Morale score', () => {
    expect(cwnMoraleBreaks(scriptedRng([4, 4]), 8)).toBe(true);
    expect(cwnMoraleBreaks(scriptedRng([4, 3]), 8)).toBe(false);
    expect(cwnMoraleBreaks(scriptedRng([4, 3]), 8, 1)).toBe(true);
  });
});
