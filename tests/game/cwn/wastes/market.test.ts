import { describe, expect, it } from 'vitest';
import {
  buy,
  buySupplies,
  sell,
  stockHere,
  worth,
} from '../../../../src/game/cwn/wastes/market.ts';
import { payFromStash } from '../../../../src/game/cwn/wastes/money.ts';
import { refuel } from '../../../../src/game/cwn/wastes/travel.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { operator } from './helpers.ts';
import { townCtx } from './town.ts';

const inTown = () => {
  const w = newWastesWorld(townCtx, [operator('a', { cash: 5000 })], createRng('t'));
  w.position = { col: 3, row: 1 };
  w.stash.scrap = 1000;
  w.stash.bullets = 100;
  return w;
};

describe('a trade post (Sam’s calls: Trade, Prices)', () => {
  it('stocks a seeded pick for the week, restricted goods on their odds, at the markup', () => {
    const w = inTown();
    const stock = stockHere(townCtx, w);
    expect(stock.map((g) => g.kind)).toEqual([
      'weapon',
      'weapon',
      'weapon',
      'weapon',
      'armor',
      'armor',
      'gear',
      'gear',
      'gear',
      'deck',
      'gear',
    ]);
    expect(stock.some((g) => g.id === 'ammunition-per-round' || g.id === 'main-tank-gun')).toBe(
      false,
    );
    const knife = townCtx.data.weapons.find((x) => x.id === nth(stock, 0).id);
    expect(nth(stock, 0).price).toBe(Math.ceil(((knife?.cost as number) * 150) / 100));
    expect(stockHere(townCtx, w)).toEqual(stock);
    w.day = 8;
    expect(stockHere(townCtx, w)).not.toEqual(stock);
    w.position = { col: 2, row: 1 };
    expect(stockHere(townCtx, w)).toEqual([]);
  });

  it('sells to an operator for bullets or scrap, never credits out here', () => {
    const w = inTown();
    const g = nth(stockHere(townCtx, w), 6);
    expect(buy(townCtx, w, g.kind, g.id, 'a', 'credits')).toBe('credits are no good out here');
    expect(buy(townCtx, w, g.kind, 'nope', 'a', 'scrap')).toBe('that isn’t on the shelf');
    expect(buy(townCtx, w, g.kind, g.id, 'z', 'scrap')).toBe('no such operator');
    expect(buy(townCtx, w, g.kind, g.id, 'a', 'scrap')).toBeNull();
    expect(buy(townCtx, w, g.kind, g.id, 'a', 'scrap')).toBeNull();
    expect(nth(w.crew, 0).inventory.find((i) => i.id === g.id)?.quantity).toBe(2);
    expect(w.stash.scrap).toBe(1000 - 2 * Math.ceil(g.price / 10));
    expect(w.log.at(-1)).toBe(`a buys ${g.name} at Town for $${g.price} in scrap.`);
  });

  it('buys the crew’s things at half list, and takes off sold armor', () => {
    const w = inTown();
    expect(worth(townCtx, 'armor', 'street-leathers')).toBe(125);
    expect(sell(townCtx, w, 'a', 'armor', 'nope', 'scrap')).toBe('they don’t have that');
    const a = nth(w.crew, 0);
    w.crew = [
      {
        ...a,
        inventory: [...a.inventory, { kind: 'gear', id: 'ammunition-empty-magazine', quantity: 1 }],
      },
    ];
    expect(sell(townCtx, w, 'a', 'gear', 'ammunition-empty-magazine', 'scrap')).toBe(
      'that’s worth nothing here',
    );
    expect(sell(townCtx, w, 'a', 'armor', 'street-leathers', 'scrap')).toBeNull();
    expect(nth(w.crew, 0).worn).toBeNull();
    expect(w.stash.scrap).toBe(1012);
    expect(sell(townCtx, w, 'a', 'weapon', 'knife', 'bullets')).toBeNull();
    expect(sell(townCtx, w, 'a', 'weapon', 'knife', 'bullets')).toBeNull();
    expect(nth(w.crew, 0).inventory.some((i) => i.id === 'knife')).toBe(false);
    expect(w.stash.bullets).toBe(120);
    expect(sell(townCtx, w, 'a', 'weapon', 'rifle', 'scrap')).toBeNull();
    expect(nth(w.crew, 0).worn).toBeNull();
    w.position = { col: 1, row: 1 };
    expect(sell(townCtx, w, 'a', 'weapon', 'rifle', 'scrap')).toBe('there’s no trade post here');
  });

  it('sells a modded unit by its serial at base worth, and buys into plain stacks', () => {
    const w = inTown();
    const a = nth(w.crew, 0);
    const modded = {
      kind: 'weapon' as const,
      id: 'knife',
      quantity: 1,
      serial: 's1',
      mods: [{ id: 'savage-impact' }],
    };
    w.crew = [{ ...a, inventory: [modded] }];
    expect(sell(townCtx, w, 'a', 'weapon', 'knife', 'scrap')).toBe('they don’t have that');
    const before = w.stash.scrap;
    expect(sell(townCtx, w, 'a', 'weapon', 'knife', 'scrap', 's1')).toBeNull();
    expect(w.stash.scrap - before).toBe(
      Math.floor(worth(townCtx, 'weapon', 'knife') / townCtx.content.currency.scrap),
    );
    expect(nth(w.crew, 0).inventory).toEqual([]);
    const g = nth(stockHere(townCtx, w), 6);
    w.crew = [{ ...a, inventory: [{ ...modded, kind: g.kind, id: g.id }] }];
    expect(buy(townCtx, w, g.kind, g.id, 'a', 'scrap')).toBeNull();
    expect(nth(w.crew, 0).inventory).toEqual([
      { ...modded, kind: g.kind, id: g.id },
      { kind: g.kind, id: g.id, quantity: 1 },
    ]);
  });

  it('keeps worn armor on when a spare is sold', () => {
    const w = inTown();
    const a = nth(w.crew, 0);
    w.crew = [
      { ...a, inventory: [...a.inventory, { kind: 'armor', id: 'street-leathers', quantity: 1 }] },
    ];
    expect(sell(townCtx, w, 'a', 'armor', 'street-leathers', 'scrap')).toBeNull();
    expect(nth(w.crew, 0).worn).toBe('street-leathers');
  });

  it('sells cyber supplies at a post or a doc', () => {
    const w = inTown();
    expect(buySupplies(townCtx, w, 0, 'scrap')).toBe('buy at least a dollar’s worth');
    expect(buySupplies(townCtx, w, 100, 'credits')).toBe('credits are no good out here');
    expect(buySupplies(townCtx, w, 100, 'scrap')).toBeNull();
    expect([w.stash.supplies, w.stash.scrap]).toEqual([100, 985]);
    w.position = { col: 1, row: 1 };
    expect(buySupplies(townCtx, w, 100, 'scrap')).toBe('supplies are sold at trade posts and docs');
  });

  it('won’t trade with foes about or after the end', () => {
    const w = inTown();
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(buy(townCtx, w, 'gear', 'x', 'a', 'scrap')).toBe('deal with the encounter first');
    expect(sell(townCtx, w, 'a', 'gear', 'x', 'scrap')).toBe('deal with the encounter first');
    expect(buySupplies(townCtx, w, 1, 'scrap')).toBe('deal with the encounter first');
    w.encounter = null;
    w.crawl = {
      site: 'x',
      level: 0,
      at: { x: 0, y: 0 },
      facing: 'n',
      minutes: 0,
      alerted: false,
      seen: {},
      hacker: null,
      link: null,
      raid: null,
      fight: null,
    };
    expect(buy(townCtx, w, 'gear', 'x', 'a', 'scrap')).toBe('the crew is inside a site');
    w.over = true;
    expect(buy(townCtx, w, 'gear', 'x', 'a', 'scrap')).toBe('the game is over');
  });

  it('sells fuel at the markup, and only the gate takes credits', () => {
    const w = inTown();
    w.rig.fuel = 20;
    expect(refuel(townCtx, w, 'credits')).toBe('credits are no good out here');
    expect(refuel(townCtx, w, 'scrap')).toBeNull();
    expect(w.stash.scrap).toBe(1000 - 15);
  });
});

describe('paying running costs from the stash', () => {
  it('spends bullets first, then scrap, all or nothing', () => {
    const w = inTown();
    w.stash = { ...w.stash, bullets: 50, scrap: 10 };
    expect(payFromStash(townCtx, w, 120)).toBe(true);
    expect([w.stash.bullets, w.stash.scrap]).toEqual([0, 3]);
    expect(payFromStash(townCtx, w, 100)).toBe(false);
    expect([w.stash.bullets, w.stash.scrap]).toEqual([0, 3]);
  });
});
