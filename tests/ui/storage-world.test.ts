import { afterEach, describe, expect, it, vi } from 'vitest';
import { wastesWorldText } from '../../src/game/cwn/wastes/save.ts';
import { newWastesWorld } from '../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../src/rules/rng.ts';
import {
  loadWastesSlot,
  replaceWastesSlot,
  saveWastesWorld,
} from '../../src/ui/chrome/storage-world.ts';
import { operator, tinyCtx } from '../game/cwn/wastes/helpers.ts';

const KEY = 'wastes-crawler.chrome.world';

/** A browser storage holding `items` that records reads; writes to keys matching `refuse` fail. */
function storage(items: Record<string, string>, refuse: RegExp | null = null) {
  const map = new Map(Object.entries(items));
  const store = {
    refuse,
    reads: [] as string[],
    getItem: (k: string) => {
      store.reads.push(k);
      return map.get(k) ?? null;
    },
    setItem: (k: string, v: string) => {
      if (store.refuse?.test(k)) throw new DOMException('full', 'QuotaExceededError');
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    map,
  };
  return store;
}

const world = () => newWastesWorld(tinyCtx, [operator('a')], createRng('slots'));

describe('Chrome Wastes save slots in browser storage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reads each slot as empty, a world, or unreadable, slot 1 on the original key', () => {
    const w = world();
    vi.stubGlobal('localStorage', storage({ [KEY]: wastesWorldText(w), [`${KEY}.3`]: '{' }));
    expect(loadWastesSlot(1)).toEqual({ kind: 'world', world: w });
    expect(loadWastesSlot(2)).toEqual({ kind: 'empty' });
    expect(loadWastesSlot(3)).toEqual({ kind: 'unreadable' });
  });

  it('reports failure when storage is unavailable', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(loadWastesSlot(1)).toEqual({ kind: 'empty' });
    expect(saveWastesWorld(1, world())).toBe(false);
    expect(replaceWastesSlot(1, world())).toBe(false);
    expect(replaceWastesSlot(1, null)).toBe(false);
  });

  it('autosaves without reading the slot or copying an unreadable save', () => {
    const store = storage({ [KEY]: '{"broken' });
    vi.stubGlobal('localStorage', store);
    const w = world();
    expect(saveWastesWorld(1, w)).toBe(true);
    expect(saveWastesWorld(1, w)).toBe(true);
    expect(store.reads).toEqual([]);
    expect([...store.map]).toEqual([[KEY, wastesWorldText(w)]]);
  });

  it('reports a failed autosave and leaves the slot as it was', () => {
    const store = storage({ [`${KEY}.2`]: 'old' }, /./);
    vi.stubGlobal('localStorage', store);
    expect(saveWastesWorld(2, world())).toBe(false);
    expect([...store.map]).toEqual([[`${KEY}.2`, 'old']]);
  });

  it('starts a game in an empty slot', () => {
    const store = storage({});
    vi.stubGlobal('localStorage', store);
    const w = world();
    expect(replaceWastesSlot(2, w)).toBe(true);
    expect([...store.map]).toEqual([[`${KEY}.2`, wastesWorldText(w)]]);
  });

  it('replaces and deletes a readable save without a copy', () => {
    const store = storage({ [KEY]: wastesWorldText(world()) });
    vi.stubGlobal('localStorage', store);
    const w = { ...world(), day: 5 };
    expect(replaceWastesSlot(1, w)).toBe(true);
    expect([...store.map]).toEqual([[KEY, wastesWorldText(w)]]);
    expect(replaceWastesSlot(1, null)).toBe(true);
    expect([...store.map]).toEqual([]);
  });

  it('copies an unreadable save once, to the first free key, before replacing it', () => {
    const store = storage({ [KEY]: '{"broken', [`${KEY}.unreadable.1`]: 'first' });
    vi.stubGlobal('localStorage', store);
    const w = world();
    expect(replaceWastesSlot(1, w)).toBe(true);
    expect(Object.fromEntries(store.map)).toEqual({
      [KEY]: wastesWorldText(w),
      [`${KEY}.unreadable.1`]: 'first',
      [`${KEY}.unreadable.2`]: '{"broken',
    });
  });

  it('adds no second copy when retrying after the slot itself failed to save', () => {
    const store = storage({ [KEY]: '{"broken' }, /world$/);
    vi.stubGlobal('localStorage', store);
    const w = world();
    expect(replaceWastesSlot(1, w)).toBe(false);
    expect(replaceWastesSlot(1, w)).toBe(false);
    store.refuse = null;
    expect(replaceWastesSlot(1, w)).toBe(true);
    expect(Object.fromEntries(store.map)).toEqual({
      [KEY]: wastesWorldText(w),
      [`${KEY}.unreadable.1`]: '{"broken',
    });
  });

  it('gives a different unreadable save a new key and leaves earlier copies alone', () => {
    const store = storage({ [KEY]: '{"broken' });
    vi.stubGlobal('localStorage', store);
    expect(replaceWastesSlot(1, world())).toBe(true);
    store.map.set(KEY, '{}');
    expect(replaceWastesSlot(1, null)).toBe(true);
    expect(Object.fromEntries(store.map)).toEqual({
      [`${KEY}.unreadable.1`]: '{"broken',
      [`${KEY}.unreadable.2`]: '{}',
    });
  });

  it('refuses to overwrite an unreadable save when the copy cannot be written', () => {
    const store = storage({ [`${KEY}.2`]: '{"broken' }, /unreadable/);
    vi.stubGlobal('localStorage', store);
    expect(replaceWastesSlot(2, world())).toBe(false);
    expect([...store.map]).toEqual([[`${KEY}.2`, '{"broken']]);
  });

  it('deletes an unreadable save even when the copy cannot be written', () => {
    const store = storage({ [`${KEY}.2`]: '{"broken' }, /unreadable/);
    vi.stubGlobal('localStorage', store);
    expect(replaceWastesSlot(2, null)).toBe(true);
    expect([...store.map]).toEqual([]);
  });
});
