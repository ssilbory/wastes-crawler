import { describe, expect, it } from 'vitest';
import { evaluateChoices, type Step, type StepStatus } from '../../src/game/character/creation.ts';
import { blankSlate } from '../../src/game/character/tabula-rasa.ts';
import { slateMissing, slateTabs } from '../../src/render/tabula-rasa-view.ts';
import { data, starter } from '../game/combat/helpers.ts';

const { steps } = evaluateChoices(blankSlate(starter('fizzwick')), data);
const all = (state: StepStatus, but: Partial<Record<Step, StepStatus>> = {}) => ({
  ...(Object.fromEntries(Object.keys(steps).map((s) => [s, state])) as typeof steps),
  ...but,
});

describe('the tabs of Tabula Rasa', () => {
  it('have magic only for a class that casts', () => {
    expect(slateTabs(true).map((t) => t.label)).toEqual([
      'Background',
      'Foci',
      'Magic',
      'Free skill',
      'Preview',
    ]);
    expect(slateTabs(false).map((t) => t.key)).toEqual([
      'background',
      'foci',
      'free-skill',
      'preview',
    ]);
  });
});

describe('what Tabula Rasa still needs', () => {
  it('names every tab with a pick to make, as a blank slate has', () => {
    expect(slateMissing(steps, true)).toBe('Still needed: Background, Foci, Magic, Free skill.');
    expect(slateMissing(steps, false)).toBe('Still needed: Background, Foci, Free skill.');
  });

  it('puts a class skill to replace on the Background tab', () => {
    const wrong = all({ state: 'ok' }, { class: { state: 'error', message: 'pick another' } });
    expect(slateMissing(wrong, true)).toBe('Still needed: Background.');
  });

  it('is nothing once all is picked', () => {
    expect(slateMissing(all({ state: 'ok' }), true)).toBeNull();
  });
});
