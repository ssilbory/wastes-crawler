import { afterEach, describe, expect, it, vi } from 'vitest';
import { wastesWorldText } from '../../src/game/cwn/wastes/save.ts';
import { newWastesWorld } from '../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../src/rules/rng.ts';
import { loadWastesSlot, saveWastesWorld } from '../../src/ui/chrome/storage-world.ts';
import { operator, tinyCtx } from '../game/cwn/wastes/helpers.ts';

const KEY = 'wastes-crawler.chrome.world';

/** A browser storage holding `items`, whose writes to keys matching `refuse` fail. */
function storage(items: Record<string, string>, refuse: RegExp | null = null) {
  const map = new Map(Object.entries(items));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (refuse?.test(k)) throw new DOMException('full', 'QuotaExceededError');
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    map,
  };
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

  it('reads a slot as empty when storage is unavailable', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(loadWastesSlot(1)).toEqual({ kind: 'empty' });
    expect(saveWastesWorld(1, world())).toBe(false);
  });

  it('saves into an empty slot', () => {
    const store = storage({});
    vi.stubGlobal('localStorage', store);
    const w = world();
    expect(saveWastesWorld(2, w)).toBe(true);
    expect([...store.map]).toEqual([[`${KEY}.2`, wastesWorldText(w)]]);
  });

  it('replaces a readable save without a copy', () => {
    const store = storage({ [KEY]: wastesWorldText(world()) });
    vi.stubGlobal('localStorage', store);
    const w = { ...world(), day: 5 };
    expect(saveWastesWorld(1, w)).toBe(true);
    expect([...store.map]).toEqual([[KEY, wastesWorldText(w)]]);
  });

  it('keeps an unreadable save aside under the first free key before replacing it', () => {
    const store = storage({
      [KEY]: '{"broken',
      [`${KEY}.unreadable.1`]: 'first',
      [`${KEY}.unreadable.2`]: 'second',
    });
    vi.stubGlobal('localStorage', store);
    const w = world();
    expect(saveWastesWorld(1, w)).toBe(true);
    expect(store.map.get(KEY)).toBe(wastesWorldText(w));
    expect(store.map.get(`${KEY}.unreadable.1`)).toBe('first');
    expect(store.map.get(`${KEY}.unreadable.2`)).toBe('second');
    expect(store.map.get(`${KEY}.unreadable.3`)).toBe('{"broken');
  });

  it('keeps an unreadable save aside before deleting it', () => {
    const store = storage({ [`${KEY}.2`]: '{}' });
    vi.stubGlobal('localStorage', store);
    expect(saveWastesWorld(2, null)).toBe(true);
    expect([...store.map]).toEqual([[`${KEY}.2.unreadable.1`, '{}']]);
  });

  it('leaves an unreadable save in place when the copy cannot be written', () => {
    const store = storage({ [KEY]: '{"broken' }, /unreadable/);
    vi.stubGlobal('localStorage', store);
    expect(saveWastesWorld(1, world())).toBe(false);
    expect(saveWastesWorld(1, null)).toBe(false);
    expect([...store.map]).toEqual([[KEY, '{"broken']]);
  });
});
