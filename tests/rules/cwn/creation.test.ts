import { describe, expect, it } from 'vitest';
import {
  addCreationSkill,
  attributeBonusProblem,
  isCwnArray,
  rollCwnScores,
  underdogEligible,
} from '../../../src/rules/cwn/creation.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';

const scores = { str: 10, dex: 17, con: 10, int: 10, wis: 10, cha: 10 };

describe('creation rules (CWN 1.1.1, 1.2.2, 1.3.1, 1.5.1)', () => {
  it('rolls 3d6 for each attribute in order', () => {
    const faces = [1, 1, 1, 6, 6, 6, 2, 3, 4, 3, 3, 3, 5, 5, 5, 1, 2, 3];
    expect(rollCwnScores(scriptedRng(faces))).toEqual([3, 18, 9, 9, 15, 6]);
  });

  it('recognizes the array in any order', () => {
    expect(isCwnArray([7, 9, 10, 11, 12, 14])).toBe(true);
    expect(isCwnArray([14, 14, 10, 11, 9, 7])).toBe(false);
    expect(isCwnArray([14, 12])).toBe(false);
  });

  it('gains a skill at level-0, then level-1, then refuses', () => {
    expect(addCreationSkill({}, 'shoot')).toEqual({ shoot: 0 });
    expect(addCreationSkill({ shoot: 0 }, 'shoot')).toEqual({ shoot: 1 });
    expect(addCreationSkill({ shoot: 1 }, 'shoot')).toBe('already-level-1');
  });

  it('checks attribute bonus allocations', () => {
    expect(attributeBonusProblem(scores, 2, 'physical', { str: 1, con: 1 })).toBeNull();
    expect(attributeBonusProblem(scores, 1, 'any', { cha: 1 })).toBeNull();
    expect(attributeBonusProblem(scores, 2, 'mental', { str: 2 })).toMatch(/mental/);
    expect(attributeBonusProblem(scores, 2, 'physical', { str: 0.5, con: 1.5 })).toMatch(/whole/);
    expect(attributeBonusProblem(scores, 2, 'any', { str: 1, int: 1, cha: 1 })).toMatch(/two/);
    expect(attributeBonusProblem(scores, 2, 'physical', { str: 1 })).toMatch(/\+2/);
    expect(attributeBonusProblem(scores, 2, 'physical', { dex: 2 })).toMatch(/18/);
  });

  it('allows the Underdog Rule at a modifier total of -1 or less', () => {
    const mods = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
    expect(underdogEligible({ ...mods, cha: -1 })).toBe(true);
    expect(underdogEligible(mods)).toBe(false);
  });
});
