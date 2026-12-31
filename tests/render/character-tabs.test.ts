import { describe, expect, it } from 'vitest';
import type { Character } from '../../src/data/schemas/index.ts';
import { characterTabs } from '../../src/render/character-tabs.ts';
import { data, starter } from '../game/combat/helpers.ts';
import { shifter, WOLF } from '../game/shifter.ts';

const keys = (c: Character) => characterTabs(data, c).map((t) => t.key);

describe('the tabs of a character’s sheet', () => {
  it('are the summary, the skills and the gear for one with no magic', () => {
    expect(characterTabs(data, starter('snag'))).toEqual([
      { key: 'summary', label: 'Summary' },
      { key: 'skills', label: 'Skills and foci' },
      { key: 'gear', label: 'Gear' },
    ]);
  });

  it('leave out the skills and foci only when there are neither', () => {
    const snag = starter('snag');
    expect(keys({ ...snag, skills: {}, foci: [] })).toEqual(['summary', 'gear']);
    expect(keys({ ...snag, skills: {} })).toContain('skills');
    expect(keys({ ...snag, foci: [] })).toContain('skills');
  });

  it('add magic for a caster', () => {
    expect(keys(starter('fizzwick'))).toEqual(['summary', 'skills', 'magic', 'gear']);
  });

  it('add forms for a Skinshifter who has one', () => {
    const c = shifter('elementalist-partial-skinshifter', [WOLF]);
    expect(keys(c)).toEqual(['summary', 'skills', 'magic', 'forms', 'gear']);
    expect(keys({ ...c, forms: [] })).not.toContain('forms');
    const formless = structuredClone(c);
    delete formless.forms;
    expect(keys(formless)).not.toContain('forms');
  });
});
