import { describe, expect, it } from 'vitest';
import {
  migrateWastesWorld,
  readWastesSlot,
  wastesWorldText,
} from '../../../../src/game/cwn/wastes/save.ts';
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

  it('loads a save from before mod work with none under way', () => {
    const w = world();
    const old: Partial<typeof w> = { ...w };
    delete old.modProjects;
    delete old.modWork;
    delete old.cyberdocMods;
    expect(readWastesSlot(JSON.stringify(old))).toEqual({ kind: 'world', world: w });
  });

  it('brings a first-version save up to date with no known foes or level-ups', () => {
    const w = world();
    const old: Partial<typeof w> = { ...w, version: 1 as unknown as 3 };
    delete old.foes;
    delete old.levelUps;
    expect(readWastesSlot(JSON.stringify(old))).toEqual({ kind: 'world', world: w });
    expect(migrateWastesWorld(null)).toBeNull();
    expect(migrateWastesWorld({ version: 3 })).toEqual({ version: 3 });
  });

  it('turns a second-version contract flag, or none, into jobs taken', () => {
    const w = world();
    const before: Partial<typeof w> = { ...w };
    delete before.quests;
    const stash: Partial<typeof w.stash> = { ...w.stash };
    delete stash.cargo;
    const load = (more: object) =>
      readWastesSlot(JSON.stringify({ ...before, stash, version: 2, ...more }));
    const taken = (status: 'active' | 'done', step: number) => ({
      kind: 'world',
      world: { ...w, quests: { 'transit-records': { status, step, acceptedDay: 1 } } },
    });
    expect(load({ contract: 'active' })).toEqual(taken('active', 0));
    expect(load({ contract: 'completed' })).toEqual(taken('done', 1));
    expect(load({ contract: 'available' })).toEqual({ kind: 'world', world: w });
    expect(load({})).toEqual({ kind: 'world', world: w });
    const first: Record<string, unknown> = { ...before, version: 1, contract: 'active' };
    delete first.foes;
    expect(readWastesSlot(JSON.stringify(first))).toEqual(taken('active', 0));
  });
});
