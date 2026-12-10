import { describe, expect, it } from 'vitest';
import { readWastesSlot, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { operator, tinyCtx } from './helpers.ts';

const world = () => newWastesWorld(tinyCtx, [operator('a')], createRng('save'));

describe('a Chrome Wastes save slot', () => {
  it('tells an empty slot, a world, and an unreadable save apart', () => {
    const w = world();
    expect(readWastesSlot(null)).toEqual({ kind: 'empty' });
    expect(readWastesSlot(wastesWorldText(w))).toEqual({ kind: 'world', world: w });
    expect(readWastesSlot('{')).toEqual({ kind: 'unreadable' });
    expect(readWastesSlot('{}')).toEqual({ kind: 'unreadable' });
    expect(readWastesSlot('')).toEqual({ kind: 'unreadable' });
  });

  it('loads a save from before factory mods with none, keeping its own mods', () => {
    const w = world();
    const rig: Partial<typeof w.rig> = { ...w.rig, mods: ['engine-1'] };
    delete rig.factory;
    const old = readWastesSlot(JSON.stringify({ ...w, rig }));
    expect(old).toMatchObject({
      kind: 'world',
      world: { rig: { mods: ['engine-1'], factory: [] } },
    });
  });
});
