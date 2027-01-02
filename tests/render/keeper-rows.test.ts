import { describe, expect, it } from 'vitest';
import { orderBrew, visitAlchemist } from '../../src/game/world/alchemists.ts';
import { commission } from '../../src/game/world/commissions.ts';
import { craftsmanState, visitCraftsman } from '../../src/game/world/craftsmen.ts';
import { enterRegion } from '../../src/game/world/enter-region.ts';
import type { World } from '../../src/game/world/types.ts';
import { visitWizard, wizardState } from '../../src/game/world/wizards.ts';
import {
  brewOffers,
  brewOrderRows,
  commissionRows,
  partRows,
  potionStock,
  smithGoods,
  smithMagic,
  wizardOrderRows,
  wizardStock,
} from '../../src/render/keeper-rows.ts';
import { data, world } from '../game/world/helpers.ts';

const first = <T>(xs: readonly T[]): T => xs[0] as T;
const hagen = first(data.content.craftsmen);
const vell = first(data.content.alchemy.alchemists);
const vorne = data.content.wizards.wizards.find((x) => x.id === 'wizard-saltwick') as Parameters<
  typeof wizardStock
>[2];

function rich(): World {
  const w = world();
  w.purse = 9000;
  return w;
}

describe('the keepers’ rows (docs/rules-adaptation.md, Crafting and modifying gear)', () => {
  it('have nothing ready from a keeper not called on', () => {
    const w = rich();
    expect(smithMagic(w, data, hagen)).toEqual([]);
    expect(smithGoods(w, data, hagen)).toEqual([]);
    expect(potionStock(w, data, vell)).toEqual([]);
    expect(wizardStock(w, data, vorne)).toEqual([]);
    expect(first(partRows(w, data, hagen))).toMatchObject({ carried: 0, stock: 0 });
  });

  it('list the craftsman’s magic and plain work at its place in the stock', () => {
    const w = rich();
    visitCraftsman(w, data);
    const st = craftsmanState(w, data, hagen);
    if (!st) throw new Error('not called on');
    st.stock = [
      { weapon: 'sword-long', bonus: 1 },
      { weapon: 'sword-long', bonus: 1 },
    ];
    st.goods = [
      { item: 'buff-coat' },
      { item: 'mace', quality: 'mastercrafted' },
      { item: 'sword-short', mod: 'razor-edge' },
      { item: 'small-shield' },
    ];
    const magic = smithMagic(w, data, hagen);
    expect(magic.map((r) => [r.key, r.index])).toEqual([
      ['Sword, Long +1 #1 of 2', 0],
      ['Sword, Long +1 #2 of 2', 1],
    ]);
    expect(first(magic)).toMatchObject({ text: '1d8+1 damage, Shock 2/AC 13, Str/Dex' });
    const goods = smithGoods(w, data, hagen);
    expect(goods.map((r) => r.name)).toEqual([
      'Buff Coat (sized to fit)',
      'mastercrafted Mace',
      'Sword, Short with Razor Edge',
      'Small Shield',
    ]);
    expect(goods.every((r) => r.price > 0 && r.line.endsWith(' crowns'))).toBe(true);
  });

  it('count each component with the party and the craftsman, and mark up what he asks', () => {
    const w = rich();
    visitCraftsman(w, data);
    const { id, type } = first(data.content.components);
    w.components = { [id]: 2 };
    const st = craftsmanState(w, data, hagen);
    if (st) st.parts = { [id]: 3 };
    const row = first(partRows(w, data, hagen));
    expect(row.line).toBe(`${row.name} (${type}): carried 2, in stock 3`);
    expect(row.asks).toBeGreaterThan(row.pays);
  });

  it('say what each potion does, and price a batch to order', () => {
    const w = rich();
    visitAlchemist(w, data);
    for (const r of potionStock(w, data, vell)) {
      expect(r.line).toMatch(/\(\d left\) · [\d.]+ crowns$/);
      expect(r.text).not.toBe('');
    }
    const one = first(brewOffers(w, data, vell, 1));
    const three = first(brewOffers(w, data, vell, 3));
    expect(one.line).toBe(`${one.name} · ${one.price} crowns a dose`);
    expect(three.line).toBe(one.line);
    expect(three.price).toBeCloseTo(one.price * 3);
  });

  it('name a wizard’s pieces by their spells', () => {
    const w = rich();
    enterRegion(w, 'pale-reach', { col: 10, row: 12 });
    w.position = { col: 10, row: 12 };
    visitWizard(w, data);
    const st = wizardState(w, data, vorne);
    const rod = first(data.content.devices.devices.filter((d) => d.device.kind === 'rod'));
    if (st) st.stock = [{ item: rod.id, spells: [] }];
    expect(first(wizardStock(w, data, vorne))).toMatchObject({
      name: rod.name,
      index: 0,
      text: rod.text,
    });
  });

  it('list the party’s orders with this keeper, each at its place among them all', () => {
    const w = rich();
    visitCraftsman(w, data);
    visitAlchemist(w, data);
    expect(commission(w, data, { weapon: 'sword-long', quality: 'mastercrafted' }).ok).toBe(true);
    expect(orderBrew(w, data, 'healing-draught', 2).ok).toBe(true);
    w.commissions.unshift({ craftsman: 'smith-eastmarch', weapon: 'mace', readyDay: 0 });
    const [job, ...more] = commissionRows(w, data, hagen);
    expect(more).toEqual([]);
    expect(job).toMatchObject({ name: 'mastercrafted Sword, Long', index: 1, ready: false });
    expect(job?.line).toMatch(/^mastercrafted Sword, Long: ready in \d+ days$/);
    w.day = 99;
    expect(first(commissionRows(w, data, hagen))).toMatchObject({
      line: 'mastercrafted Sword, Long: ready',
      ready: true,
    });
    expect(first(brewOrderRows(w, data, vell)).name).toBe('2 × Healing Draught');
    const spell = first(data.srd.spells.filter((s) => s.level === 1)).id;
    w.wizardOrders = [{ wizard: vorne.id, item: 'scroll', spells: [spell], readyDay: 1 }];
    expect(first(wizardOrderRows(w, data, vorne)).name).toMatch(/^Scroll of /);
  });
});
