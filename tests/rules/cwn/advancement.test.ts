import { describe, expect, it } from 'vitest';
import {
  boostProblem,
  levelForXp,
  levelHp,
  skillPointsPerLevel,
  skillRaiseProblem,
} from '../../../src/rules/cwn/advancement.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';

describe('advancement (CWN 2.7.0, 2.7.1)', () => {
  it('reads levels off the fast track', () => {
    expect([0, 2, 3, 5, 6, 12, 93, 500].map(levelForXp)).toEqual([1, 1, 2, 2, 3, 4, 10, 10]);
  });

  it('rolls hit points a die a level, plus Con, never under 1 a die; or adds one', () => {
    expect(levelHp(scriptedRng([6, 6]), 2, 0, false, 8)).toBe(12);
    expect(levelHp(scriptedRng([1, 1]), 2, -1, false, 8)).toBe(9);
    expect(levelHp(scriptedRng([1, 1]), 2, -1, true, 3)).toBe(4);
  });

  it('gives three skill points a level, four with Educated', () => {
    expect([skillPointsPerLevel(false), skillPointsPerLevel(true)]).toEqual([3, 4]);
  });

  it('gates skill levels by character level, up to level-4', () => {
    expect(skillRaiseProblem(1, 1)).toBeNull();
    expect(skillRaiseProblem(2, 2)).toBe('level-2 needs character level 3');
    expect(skillRaiseProblem(4, 9)).toBeNull();
    expect(skillRaiseProblem(5, 10)).toBe('skills stop at level-4');
  });

  it('gates attribute boosts by count, level, and the Underdog Rule', () => {
    expect(boostProblem(1, 1, false)).toBeNull();
    expect(boostProblem(3, 2, false)).toBe('a boost number 3 needs character level 3');
    expect(boostProblem(6, 10, false)).toBe('five boosts at most');
    expect(boostProblem(1, 5, true)).toBe('the Underdog Rule rules out attribute boosts');
  });
});
