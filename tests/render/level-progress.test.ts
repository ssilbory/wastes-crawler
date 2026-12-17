import { describe, expect, it } from 'vitest';
import { crewLabel, hasLevelChoices, levelProgress } from '../../src/render/level-progress.ts';
import { operator } from '../game/cwn/wastes/helpers.ts';

const spent = { skillPoints: 0, pendingFoci: 0, pendingEdges: 0 };

describe('level ups on show', () => {
  it('has choices with points or picks left, and says so on the crew’s tab', () => {
    const done = operator('a', spent);
    expect(hasLevelChoices(done)).toBe(false);
    for (const left of [{ skillPoints: 1 }, { pendingFoci: 1 }, { pendingEdges: 1 }])
      expect(hasLevelChoices({ ...done, ...left })).toBe(true);
    expect(crewLabel([done])).toBe('Crew and rig');
    expect(crewLabel([done, { ...done, skillPoints: 1 }])).toBe('Crew and rig · Level ups');
  });

  it('gives the XP the next level takes, until there is none', () => {
    expect(levelProgress(operator('a', { level: 1, xp: 2 }))).toBe(
      'Level 1 · 2 XP · Level 2 at 3 XP',
    );
    expect(levelProgress(operator('a', { level: 10, xp: 99 }))).toBe(
      'Level 10 · 99 XP · Maximum level',
    );
  });
});
