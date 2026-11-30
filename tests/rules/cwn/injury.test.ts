import { describe, expect, it } from 'vitest';
import {
  cwnCanAddStrain,
  cwnFirstAid,
  cwnStabilizeDifficulty,
  cwnZeroHp,
  rollMajorInjury,
  type ZeroHpInput,
} from '../../../src/rules/cwn/injury.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';

describe('stabilizing (CWN 2.5.1)', () => {
  it('is 8 plus rounds since the fall, +2 without a medkit', () => {
    expect(cwnStabilizeDifficulty(0, true)).toBe(8);
    expect(cwnStabilizeDifficulty(3, false)).toBe(13);
  });
});

describe('cwnZeroHp (CWN 2.5.1, 2.5.6)', () => {
  const base: ZeroHpInput = {
    nonLethal: false,
    frail: false,
    nameless: false,
    catastrophic: false,
    traumatizedThisScene: false,
  };

  it('sorts each way of reaching zero', () => {
    expect(cwnZeroHp(base)).toBe('mortally-injured');
    expect(cwnZeroHp({ ...base, traumatizedThisScene: true })).toBe('major-injury-risk');
    expect(cwnZeroHp({ ...base, frail: true })).toBe('dead');
    expect(cwnZeroHp({ ...base, nameless: true })).toBe('dead');
    expect(cwnZeroHp({ ...base, catastrophic: true })).toBe('dead');
    expect(cwnZeroHp({ ...base, nonLethal: true, frail: true })).toBe('incapacitated');
  });
});

describe('rollMajorInjury (CWN 2.5.6)', () => {
  it('reads the d12 table', () => {
    expect(rollMajorInjury(scriptedRng([1])).injury).toBe('instant-death');
    expect(rollMajorInjury(scriptedRng([4])).injury).toBe('eye-damage');
    expect(rollMajorInjury(scriptedRng([10])).injury).toBe('system-damage');
    expect(rollMajorInjury(scriptedRng([11])).injury).toBe('flesh-wound');
    expect(rollMajorInjury(scriptedRng([12])).injury).toBe('flesh-wound');
  });

  it('holds modified rolls between 1 and 12', () => {
    expect(rollMajorInjury(scriptedRng([2]), -3)).toEqual({ roll: 1, injury: 'instant-death' });
    expect(rollMajorInjury(scriptedRng([11]), 4)).toEqual({ roll: 12, injury: 'flesh-wound' });
  });
});

describe('System Strain and first aid (CWN 2.5.2, 2.5.4)', () => {
  it('allows Strain up to the Constitution score', () => {
    expect(cwnCanAddStrain(9, 1, 10)).toBe(true);
    expect(cwnCanAddStrain(10, 1, 10)).toBe(false);
  });

  it('heals 1d6 plus Heal, or 1d6-1 untrained, never below zero', () => {
    expect(cwnFirstAid(scriptedRng([3]), 2)).toBe(5);
    expect(cwnFirstAid(scriptedRng([3]), null)).toBe(2);
    expect(cwnFirstAid(scriptedRng([1]), null)).toBe(0);
  });
});
