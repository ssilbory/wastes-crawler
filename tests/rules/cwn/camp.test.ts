import { describe, expect, it } from 'vitest';
import {
  campDifficulty,
  checkChance,
  failedBy,
  scavengeFind,
} from '../../../src/rules/cwn/camp.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';

// Sam's calls (docs/rules-adaptation.md, Chrome Wastes: Camp) on CWN 2.3.0 and 2.3.1.
const rules = { scrap: { count: 1, sides: 4, modifier: 0 }, fuelAt: 12, fuel: 0.5 };

describe('camp job checks', () => {
  it('start at 8 and grow with the map’s depth', () => {
    expect(campDifficulty(8, 0)).toBe(8);
    expect(campDifficulty(8, 2)).toBe(10);
  });

  it('say how far a check fell short, and 0 on a success', () => {
    expect(failedBy(5, 9)).toBe(4);
    expect(failedBy(9, 9)).toBe(0);
    expect(failedBy(12, 9)).toBe(0);
  });

  it('give 2d6 odds, from certain to hopeless', () => {
    expect(checkChance(0, 2)).toBe(1);
    expect(checkChance(0, 7)).toBeCloseTo(21 / 36);
    expect(checkChance(1, 8)).toBeCloseTo(21 / 36);
    expect(checkChance(-1, 12)).toBe(0);
  });
});

describe('scavenging', () => {
  it('finds nothing on a failure, and draws no dice', () => {
    expect(scavengeFind(scriptedRng([]), 7, 8, rules)).toEqual({ scrap: 0, fuel: 0 });
  });

  it('finds the scrap dice on a success, and fuel too on 12 or more', () => {
    expect(scavengeFind(scriptedRng([3]), 8, 8, rules)).toEqual({ scrap: 3, fuel: 0 });
    expect(scavengeFind(scriptedRng([4]), 12, 8, rules)).toEqual({ scrap: 4, fuel: 0.5 });
  });
});
