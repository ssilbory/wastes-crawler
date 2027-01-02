import { describe, expect, it } from 'vitest';
import type { InventoryEntry } from '../../src/game/character/items.ts';
import { buyMount } from '../../src/game/world/mounts.ts';
import { sell, setLocation } from '../../src/game/world/shop.ts';
import { rowKeys } from '../../src/render/row-keys.ts';
import { KINDS, loadRows, packRows, stockRows } from '../../src/render/shop-rows.ts';
import { data, fullShop, member, world } from '../game/world/helpers.ts';

const line = (id: string, more: Partial<InventoryEntry> = {}): InventoryEntry => ({
  id,
  quantity: 1,
  location: 'stowed',
  ...more,
});

describe('keys of rows that have nothing of their own to tell them apart', () => {
  it('number those alike out of how many there are, so none left is taken for one gone', () => {
    const three = rowKeys(['torch', 'rope', 'torch', 'torch']);
    expect(three).toEqual(['torch #1 of 3', 'rope', 'torch #2 of 3', 'torch #3 of 3']);
    for (const left of [rowKeys(['rope', 'torch', 'torch']), rowKeys(['rope', 'torch'])])
      expect(left.filter((key) => three.includes(key))).toEqual(['rope']);
  });
});

describe('the shop’s rows (docs/rules-adaptation.md, Progression and economy)', () => {
  it('list the stock kind by kind, with each thing’s price and numbers', () => {
    const rows = stockRows(world(), fullShop);
    const order = Object.keys(KINDS);
    const kinds = rows.map((r) => order.indexOf(r.kind));
    expect(kinds).toEqual([...kinds].sort((a, b) => a - b));
    expect(rows.find((r) => r.key === 'sword-long')).toMatchObject({
      name: 'Sword, Long',
      line: 'Sword, Long · 100 crowns · 1d8 damage, Shock 2/AC 13, Str/Dex',
      price: 100,
      text: '1d8 damage, Shock 2/AC 13, Str/Dex · Encumbrance 1',
    });
    expect(rows.find((r) => r.key === 'crowbar')?.line).toBe('Crowbar · 4 crowns');
  });

  it('say of a line in the pack how many, where, in what repair, and what it does', () => {
    const w = world();
    const snag = member(w, 'Snag');
    snag.character.inventory = [
      line('torch', { quantity: 4 }),
      line('sword-long', {
        location: 'readied',
        bonus: 1,
        mods: [{ id: 'razor-edge', components: [] }],
        upkeep: 1,
      }),
      line('healing-draught'),
      line('no-such-thing'),
    ];
    const rows = packRows(w, data, snag);
    expect(rows.map((r) => [r.name, r.index, r.entry.id])).toEqual([
      ['Torch', 0, 'torch'],
      ['Sword, Long +1 (Razor Edge)', 1, 'sword-long'],
      ['Healing Draught', 2, 'healing-draught'],
      ['no-such-thing', 3, 'no-such-thing'],
    ]);
    expect(rows[0]?.text).toMatch(/^4 held · stowed · Encumbrance/);
    expect(rows[0]?.each).toBeGreaterThan(0);
    expect(rows[1]?.text).toContain('readied · unmaintained · 1d8+1 damage');
    expect(rows[2]?.text).toContain('System Strain');
    expect(rows[3]?.text).toBe('stowed');
  });

  it('keep each line’s key as others go, and as it is moved or sold down', () => {
    const w = world();
    const snag = member(w, 'Snag');
    snag.character.inventory = [
      line('rope-50'),
      line('torch', { quantity: 4 }),
      line('mace'),
      line('mace'),
    ];
    const before = packRows(w, data, snag).map((r) => r.key);
    expect(new Set(before).size).toBe(4);
    sell(w, data, snag.id, 1, 2);
    setLocation(w, data, snag.id, 2, 'readied');
    expect(packRows(w, data, snag).map((r) => r.key)).toEqual(before);
    sell(w, data, snag.id, 0, 1);
    expect(packRows(w, data, snag).map((r) => r.key)).toEqual(before.slice(1));
  });

  it('list each beast’s load, or that it carries nothing yet', () => {
    const w = world();
    w.purse = 50_000;
    const [elk, bison] = data.content.mountRules.mounts;
    for (const t of [elk, bison]) buyMount(w, data, (t as { id: string }).id);
    const first = w.mounts[0] as (typeof w.mounts)[number];
    first.inventory = [line('torch', { quantity: 3 })];
    const rows = loadRows(w, data);
    expect(rows[0]).toMatchObject({
      name: 'Torch',
      line: `${first.name}: Torch ×3 (stowed)`,
      holder: { id: first.id, name: first.name },
      item: { index: 0 },
    });
    expect(rows[1]).toMatchObject({ line: `${w.mounts[1]?.name}: nothing yet`, item: null });
  });
});
