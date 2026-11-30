import { describe, expect, it } from 'vitest';
import {
  convertedHp,
  convertedTraumaTarget,
  halfDamage,
  naturalTrauma,
} from '../../../src/rules/cwn/convert.ts';
import { INFECTION_STRAIN, shiftsBetween } from '../../../src/rules/cwn/infection.ts';

// vendor/wwn-srd/5.0 Monsters and Foes/Monster and NPC Stats.md to vendor/cwn-srd/ 5.2.0; Sam's calls.
describe('converting a WWN line', () => {
  it('gives the average hit points, twice that for the undead', () => {
    expect(convertedHp(1, false)).toBe(5);
    expect(convertedHp(2, false)).toBe(9);
    expect(convertedHp(2, true)).toBe(18);
  });

  it('raises the Trauma Target a point per four hit dice', () => {
    expect([1, 4, 10].map(convertedTraumaTarget)).toEqual([6, 7, 8]);
  });

  it('gives natural attacks a d6 Trauma Die, x3 for the heavy hitters', () => {
    expect(naturalTrauma({ count: 1, sides: 6, modifier: 0 }).rating).toBe(2);
    expect(naturalTrauma({ count: 2, sides: 6, modifier: 0 }).rating).toBe(3);
  });

  it('halves bullets, rounding down', () => {
    expect(halfDamage(7)).toBe(3);
  });
});

describe('infection’s clock', () => {
  it('counts the shifts that end between two step counts', () => {
    expect(shiftsBetween(0, 1)).toBe(0);
    expect(shiftsBetween(1, 2)).toBe(1);
    expect(shiftsBetween(3, 8)).toBe(3);
    expect(INFECTION_STRAIN).toBe(2);
  });
});
