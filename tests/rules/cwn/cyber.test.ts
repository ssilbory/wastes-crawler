import { describe, expect, it } from 'vitest';
import { loadCwnSrd } from '../../../src/data/cwn.ts';
import {
  alienationCheck,
  alienationFor,
  alienationMaximum,
  canAcceptStrain,
  cyberScore,
  effectiveStrain,
  installTier,
  monthlyMaintenance,
  rollComplication,
  strainAllowance,
  surgeryResult,
} from '../../../src/rules/cwn/cyber.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';

const tiers = loadCwnSrd()['install-tiers'];

describe('installing cyber (CWN 3.6.1)', () => {
  it('finds the surgery tier by System Strain', () => {
    expect(installTier(tiers, 0)).toMatchObject({ cost: 100, difficulty: 7 });
    expect(installTier(tiers, 0.25)).toMatchObject({ cost: 500, difficulty: 8 });
    expect(installTier(tiers, 1)).toMatchObject({ cost: 2500, difficulty: 10 });
    expect(installTier(tiers, 3)).toMatchObject({ cost: 12500, difficulty: 11 });
    expect(installTier(tiers, 4)).toMatchObject({ cost: 50000, difficulty: 12 });
    // Between the table's rows, the next tier up.
    expect(installTier(tiers, 0.55)).toMatchObject({ difficulty: 10 });
  });

  it('reads the surgery check: success, a complication on a near miss, failure past that', () => {
    expect(surgeryResult(10, 10)).toBe('success');
    expect(surgeryResult(8, 10)).toBe('complication');
    expect(surgeryResult(7, 10)).toBe('failure');
  });

  it('rolls a d12 complication', () => {
    expect(rollComplication(scriptedRng([7]))).toBe(7);
  });

  it('refuses Strain past the maximum', () => {
    expect(canAcceptStrain(9, 1, 10)).toBe(true);
    expect(canAcceptStrain(9.5, 1, 10)).toBe(false);
  });
});

describe('cyber upkeep and effects (CWN 3.6.4, 3.6.7)', () => {
  it('costs 5% of the base cost a month', () => {
    expect(monthlyMaintenance(40000)).toBe(2000);
  });

  it('halves eye and ear implant Strain with cybereyes or cyberears', () => {
    expect(effectiveStrain(0.5, true)).toBe(0.25);
    expect(effectiveStrain(0.5, false)).toBe(0.5);
  });

  it('lets Infrastructure Baseline ignore Strain up to 12 minus Constitution', () => {
    expect(strainAllowance(9, 12)).toBe(3);
    expect(strainAllowance(14, 12)).toBe(0);
  });

  it('sets attributes to 14 or +2, or to 18', () => {
    expect(cyberScore(10, 'fourteen-or-plus-two')).toBe(14);
    expect(cyberScore(15, 'fourteen-or-plus-two')).toBe(17);
    expect(cyberScore(17, 'fourteen-or-plus-two')).toBe(18);
    expect(cyberScore(9, 'eighteen')).toBe(18);
  });
});

describe('Alienation (CWN 3.6.8)', () => {
  it('gains Strain rounded up, plus 2 for Nerve cyber', () => {
    expect(alienationFor(0.25, false)).toBe(1);
    expect(alienationFor(0, false)).toBe(0);
    expect(alienationFor(2, true)).toBe(4);
  });

  it('allows Wisdom plus each syndrome’s bonus', () => {
    expect(alienationMaximum(10, [3, 4])).toBe(17);
  });

  it('gains a point on a d20 at or under the current Alienation', () => {
    expect(alienationCheck(scriptedRng([5]), 5)).toEqual({ roll: 5, gained: true });
    expect(alienationCheck(scriptedRng([6]), 5).gained).toBe(false);
  });
});
