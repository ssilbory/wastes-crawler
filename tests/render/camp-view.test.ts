import { describe, expect, it } from 'vitest';
import type { Operator } from '../../src/data/schemas/cwn/index.ts';
import { newWastesWorld } from '../../src/game/cwn/wastes/world.ts';
import { campView } from '../../src/render/camp-view.ts';
import { createRng } from '../../src/rules/rng.ts';
import { operator, tinyCtx } from '../game/cwn/wastes/helpers.ts';

// Sam's calls (docs/rules-adaptation.md, Chrome Wastes: Camp), against 8 on the tiny map.
const medkit = { kind: 'gear' as const, id: 'kit-medkit', quantity: 1 };
const world = (crew: Operator[]) => newWastesWorld(tinyCtx, crew, createRng('v'));

describe('the camp panel', () => {
  it('lists each job with its check and odds; the downed only sleep', () => {
    const doc = operator('d', { name: 'Doc', skills: { heal: 1 }, inventory: [medkit] });
    const down = operator('z', { name: 'Zed', hp: 0 });
    const view = campView(tinyCtx, world([operator('a', { name: 'Ana' }), doc, down]));
    expect(view.rows[0]).toEqual({
      id: 'a',
      name: 'Ana',
      canWork: true,
      options: [
        { job: 'sleep', label: 'Sleep' },
        { job: 'watch', label: 'Keep watch · Wis/Notice +1', check: 'Wis/Notice +1' },
        { job: 'rig', label: 'Work on the rig · Int/Fix -1, 28%', check: 'Int/Fix -1, 28%' },
        {
          job: 'scavenge',
          label: 'Scavenge nearby · Wis/Survive -1, 28%',
          check: 'Wis/Survive -1, 28%',
        },
        {
          job: 'patch',
          label: 'Patch up the crew · Int or Dex/Heal -1, 28% (no medkit)',
          check: 'Int or Dex/Heal -1, 28% (no medkit)',
        },
      ],
    });
    expect(view.rows[1]?.options.at(-1)?.label).toBe('Patch up the crew · Int or Dex/Heal +1, 58%');
    expect(view.rows[2]).toMatchObject({ canWork: false, options: [{ job: 'sleep' }] });
  });

  it('says what the night holds: a site’s safety, an Alert operator, a watch, lost rest', () => {
    const w = world([operator('a', { name: 'Ana' })]);
    expect(campView(tinyCtx, w).notes).toEqual([
      'Jobs are checked against 8 out here.',
      'No foes come at the camp at The Gate.',
    ]);
    w.position = { col: 2, row: 0 };
    expect(campView(tinyCtx, w).notes[1]).toBe(
      "Foes may come in the night, but Ana is Alert: the crew won't be caught unaware.",
    );
    w.crew = [operator('a', { hp: 0 })];
    expect(campView(tinyCtx, w).notes[1]).toBe(
      'Foes may come in the night: a watch may spot them before they strike.',
    );
    w.crew = [operator('a', { foci: [] })];
    w.living = { ...w.living, squatting: true };
    expect(campView(tinyCtx, w).notes.slice(1)).toEqual([
      'Foes may come in the night: a watch may spot them before they strike.',
      'No one will rest tonight: the crew is squatting.',
    ]);
  });
});
