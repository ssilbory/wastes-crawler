import { describe, expect, it } from 'vitest';
import { stow, stowGrimoire } from '../../../../src/game/cwn/wastes/magic-items.ts';
import {
  buyMagic,
  magicStock,
  magicWorth,
  sellMagic,
} from '../../../../src/game/cwn/wastes/magic-market.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { operator, tinyCtx } from './helpers.ts';
import { townCtx } from './town.ts';

// Sam's calls, Chrome Wastes magic items: far trade posts shelve magic; any trade post buys it.
const inTown = (magic = true) => {
  const w = newWastesWorld(townCtx, [operator('a')], createRng('t'), magic);
  w.position = { col: 3, row: 1 };
  w.stash.scrap = 100000;
  w.stash.bullets = 100;
  return w;
};

describe('magic at a trade post', () => {
  it('is shelved a few a week, with a grimoire, far out and in magic games only', () => {
    const w = inTown();
    const stock = magicStock(townCtx, w);
    expect(stock).toHaveLength(3);
    expect(nth(stock, 2).id).toMatch(/^grimoire:/);
    expect(magicStock(townCtx, w)).toEqual(stock);
    expect(magicStock(townCtx, inTown(false))).toEqual([]);
    const near = newWastesWorld(tinyCtx, [operator('a')], createRng('t'), true);
    expect(magicStock(tinyCtx, near)).toEqual([]);
    const cityCtx = {
      ...townCtx,
      content: {
        ...townCtx.content,
        maps: townCtx.content.maps.map((m) => ({ ...m, markup: 0 })),
      },
    };
    const city = newWastesWorld(cityCtx, [operator('a')], createRng('t'), true);
    city.position = { col: 3, row: 1 };
    expect(magicStock(cityCtx, city)).toEqual([]);
    w.position = { col: 0, row: 0 };
    expect(magicStock(townCtx, w)).toEqual([]);
  });

  it('sells into the stash, named, and grimoires too', () => {
    const w = inTown();
    const [item, , book] = magicStock(townCtx, w);
    expect(buyMagic(townCtx, w, 'nonesuch', 'scrap')).toBe('that isn’t on the shelf');
    expect(buyMagic(townCtx, w, (item as { id: string }).id, 'credits')).not.toBeNull();
    expect(buyMagic(townCtx, w, (item as { id: string }).id, 'scrap')).toBeNull();
    expect(nth(w.stash.magic, 0)).toMatchObject({ identified: true, linked: null });
    expect(buyMagic(townCtx, w, (book as { id: string }).id, 'scrap')).toBeNull();
    expect(w.stash.grimoires).toHaveLength(1);
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(buyMagic(townCtx, w, 'x', 'scrap')).not.toBeNull();
  });

  it('buys unlinked magic and grimoires at the usual share', () => {
    const w = inTown();
    const m = stow(townCtx, w, 'knife-plus-1', false);
    stowGrimoire(w, 'blast');
    const g = nth(w.stash.grimoires, 0);
    expect(magicWorth(townCtx, m.uid, w)).toBe(12500);
    expect(magicWorth(townCtx, g.uid, w)).toBe(10000);
    expect(magicWorth(townCtx, 'gone', w)).toBe(10000);
    w.stash.magic = [...w.stash.magic, { ...m, uid: 'odd', item: 'nonesuch' }];
    expect(magicWorth(townCtx, 'odd', w)).toBe(0);
    w.stash.magic = [m];
    w.stash.magic = [{ ...m, linked: 'a' }];
    expect(sellMagic(townCtx, w, m.uid, 'scrap')).toBe('unlink it first');
    w.stash.magic = [m];
    expect(sellMagic(townCtx, w, 'nope', 'scrap')).toBe('the crew doesn’t have that');
    const scrap = w.stash.scrap;
    expect(sellMagic(townCtx, w, m.uid, 'scrap')).toBeNull();
    expect(w.stash.scrap).toBeGreaterThan(scrap);
    expect(w.log.at(-1)).toMatch(/^The crew sells an unknown magic weapon at Town for/);
    expect(sellMagic(townCtx, w, g.uid, 'bullets')).toBeNull();
    expect(w.log.at(-1)).toMatch(/^The crew sells a grimoire at Town for/);
    w.position = { col: 0, row: 0 };
    expect(sellMagic(townCtx, w, g.uid, 'bullets')).toBe('there’s no trade post here');
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(sellMagic(townCtx, w, g.uid, 'bullets')).not.toBeNull();
  });
});
