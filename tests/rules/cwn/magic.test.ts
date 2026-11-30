import { describe, expect, it } from 'vitest';
import { loadCwnSrd } from '../../../src/data/cwn.ts';
import {
  cursePenalty,
  hasteRounds,
  hasteStrain,
  healInjuryDice,
  mageEffortMax,
  overcast,
  precognitionStrain,
  preparedLimit,
  slowDice,
  spellLevel,
} from '../../../src/rules/cwn/magic.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';

const table = loadCwnSrd().overcasting;

// vendor/cwn-srd/ 6.1.1 to 6.1.3.5.
describe('mage numbers', () => {
  it('count at most ten levels (6.1.3.4)', () => {
    expect(spellLevel(3)).toBe(3);
    expect(spellLevel(12)).toBe(10);
  });

  it('give Effort from the better of Int and Wis plus Cast, at least 1 (6.1.1)', () => {
    expect(mageEffortMax(1, 2, 1, [])).toBe(3);
    expect(mageEffortMax(-1, -2, 0, [])).toBe(1);
  });

  it('take each implant off Effort, at least a point apiece (6.1.2)', () => {
    // The SRD's example: implants of 2, 0, and 0.5 Strain cost four points.
    expect(mageEffortMax(2, 0, 3, [2, 0, 0.5])).toBe(1);
    expect(mageEffortMax(0, 0, 0, [1])).toBe(0);
  });

  it('prepare half the level, rounded up, plus Cast (6.1.3.1)', () => {
    expect(preparedLimit(1, 1)).toBe(2);
    expect(preparedLimit(10, 4)).toBe(9);
  });

  it('read the overcasting table with Cast, Con, and -2 for a day spell (6.1.3.3)', () => {
    expect(overcast(scriptedRng([1]), table, { cast: 0, con: 0, day: true })).toMatchObject({
      total: -1,
      outcome: 'death',
      strain: 0,
    });
    expect(overcast(scriptedRng([3]), table, { cast: 0, con: 0, day: false }).outcome).toBe(
      'mortal',
    );
    expect(overcast(scriptedRng([6]), table, { cast: 1, con: 0, day: false })).toMatchObject({
      outcome: 'unconscious',
      strain: 4,
    });
    expect(overcast(scriptedRng([10]), table, { cast: 0, con: 1, day: false })).toMatchObject({
      outcome: 'stunned',
      strain: 2,
    });
    expect(overcast(scriptedRng([16]), table, { cast: 0, con: 0, day: false }).outcome).toBe(
      'lose-main',
    );
    expect(overcast(scriptedRng([20]), table, { cast: 2, con: 1, day: false })).toMatchObject({
      total: 23,
      outcome: 'none',
      strain: 1,
      text: 'Gain 1 System Strain',
    });
  });

  it('scale the spells (6.1.3.5)', () => {
    expect([1, 5, 9].map(cursePenalty)).toEqual([1, 2, 3]);
    expect([1, 3, 4, 12].map(healInjuryDice)).toEqual([1, 1, 2, 4]);
    expect([1, 2, 3, 12].map(slowDice)).toEqual([1, 1, 2, 5]);
    expect(hasteRounds(scriptedRng([4]))).toBe(5);
    expect([0, 1, 2].map(hasteStrain)).toEqual([0, 1, 2]);
    expect([0, 1, 2].map(precognitionStrain)).toEqual([1, 2, 3]);
  });
});
