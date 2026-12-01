import { describe, expect, it } from 'vitest';
import {
  readWastesSlot,
  wastesWorldText,
  wastesWorldToSave,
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

  it('saves into an empty slot with nothing to keep aside', () => {
    const w = world();
    expect(wastesWorldToSave(null, w)).toEqual({ text: wastesWorldText(w), backup: null });
    expect(wastesWorldToSave(null, null)).toEqual({ text: null, backup: null });
  });

  it('replaces or clears a readable save without keeping it', () => {
    const old = wastesWorldText(world());
    const w = { ...world(), day: 4 };
    expect(wastesWorldToSave(old, w)).toEqual({ text: wastesWorldText(w), backup: null });
    expect(wastesWorldToSave(old, null)).toEqual({ text: null, backup: null });
  });

  it('keeps an unreadable save aside when replacing or clearing it', () => {
    const w = world();
    expect(wastesWorldToSave('{"broken', w)).toEqual({
      text: wastesWorldText(w),
      backup: '{"broken',
    });
    expect(wastesWorldToSave('{}', null)).toEqual({ text: null, backup: '{}' });
  });
});
