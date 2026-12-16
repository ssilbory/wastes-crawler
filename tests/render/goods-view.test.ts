import { describe, expect, it } from 'vitest';
import type { MagicItem, WastesWorld } from '../../src/data/schemas/cwn/index.ts';
import { stow, stowGrimoire } from '../../src/game/cwn/wastes/magic-items.ts';
import { magicStock } from '../../src/game/cwn/wastes/magic-market.ts';
import { stockHere } from '../../src/game/cwn/wastes/market.ts';
import {
  goodsText,
  grimoireText,
  magicText,
  payText,
  sellLine,
  sellRows,
  shelfRows,
} from '../../src/render/goods-view.ts';
import { operator } from '../game/cwn/wastes/helpers.ts';
import { inTown, modded } from '../game/cwn/wastes/mod-helpers.ts';
import { townCtx as ctx } from '../game/cwn/wastes/town.ts';

const withMagic = (w: WastesWorld) => Object.assign(w, { magic: true });

describe('what an item does', () => {
  it('gives a weapon’s numbers, and only those it has', () => {
    expect(goodsText(ctx, 'weapon', 'light-pistol')).toEqual([
      '1d6 damage · Trauma 1d8 ×2 · range 10/80 m · magazine 15 · encumbrance 1',
    ]);
    const all = ctx.data.weapons.map((w) => goodsText(ctx, 'weapon', w.id)[0]).join('\n');
    for (const trait of [
      'non-lethal',
      'burst fire',
      'can suppress',
      'hurts machines',
      'two hands',
      'no encumbrance',
    ])
      expect(all).toContain(trait);
    expect(all).toMatch(/Shock \d+\/1\d/);
  });

  it('marks Shock that hurts any armor', () => {
    const sharp = ctx.data.weapons.find((w) => w.shock) as (typeof ctx.data.weapons)[number];
    const weapons = [{ ...sharp, id: 'edge', shock: { damage: 2, maxAc: null } }];
    const data = { ...ctx.data, weapons };
    expect(goodsText({ ...ctx, data }, 'weapon', 'edge')[0]).toContain('Shock 2/any');
  });

  it('gives armor’s and an accessory’s, a deck’s, and gear’s, with what the book says', () => {
    expect(goodsText(ctx, 'armor', 'ordinary-clothing')).toEqual([
      'AC 10 ranged, 10 melee · Soak 0 · encumbrance 0',
      expect.stringContaining('fashionable people'),
    ]);
    const worn = ctx.data.armor.map((a) => goodsText(ctx, 'armor', a.id));
    const all = worn.flat().join('\n');
    expect(all).toMatch(/\+\d ranged AC, \+\d melee AC/);
    expect(all).toContain('heavy');
    expect(all).toMatch(/Trauma Target \+\d/);
    const plain = ctx.data.armor.map((a) => ({ ...a, description: null }));
    const bare = { ...ctx, data: { ...ctx.data, armor: plain } };
    expect(goodsText(bare, 'armor', 'ordinary-clothing')).toHaveLength(1);
    expect(goodsText(ctx, 'deck', 'scrap-deck')).toEqual([
      'Access 1 · Memory 8 · CPU 2 · Shielding 5 · encumbrance 1',
    ]);
    expect(goodsText(ctx, 'gear', 'kit-medkit')[0]).toMatch(/^encumbrance/);
    const gear = ctx.data.gear.map((g) => ({ ...g, description: null }));
    expect(goodsText({ ...ctx, data: { ...ctx.data, gear } }, 'gear', 'kit-medkit')).toHaveLength(
      1,
    );
    expect(goodsText(ctx, 'gear', 'memory-stick')[0]).toMatch(/^Holds \d+ programs/);
  });

  it('says nothing of an item the book no longer has', () => {
    for (const kind of ['weapon', 'armor', 'deck', 'gear'] as const)
      expect(goodsText(ctx, kind, 'gone')).toEqual([]);
  });

  it('says what magic does: weapons, armor, wands, elixirs, and charms', () => {
    const item = (id: string) =>
      ctx.rules.magic.treasure.items.find((i) => i.id === id) as MagicItem;
    expect(magicText(ctx, item('knife-plus-2'))[0]).toBe('+2 to hit and damage');
    expect(magicText(ctx, item('street-leathers-plus-1'))[0]).toBe('+1 to AC');
    expect(magicText(ctx, item('wand-blast'))[0]).toMatch(/^Casts Blast at level \d/);
    expect(magicText(ctx, item('wand-blast'))).toHaveLength(2);
    expect(magicText(ctx, { ...item('wand-blast'), spell: 'gone' } as MagicItem)).toEqual([
      expect.stringContaining('Casts gone'),
    ]);
    expect(magicText(ctx, item('mending-draught'))[0]).toMatch(/^Heals \d+d\d/);
    expect(magicText(ctx, item('clearing-draught'))[0]).toMatch(/^eases \d System Strain$/);
    expect(magicText(ctx, item('ward-luck-1'))).toEqual(['+1 to Luck saves']);
    expect(grimoireText(ctx, 'blast')[0]).toBe('A mage studies it to learn Blast.');
    expect(grimoireText(ctx, 'gone')).toEqual([]);
  });
});

describe('a trade post’s rows', () => {
  it('lists the stock, the magic, and supplies, each with its price and what it does', () => {
    const w = withMagic(inTown([operator('a')]));
    const rows = shelfRows(ctx, w);
    const stock = stockHere(ctx, w);
    expect(rows).toHaveLength(stock.length + magicStock(ctx, w).length + 3);
    expect(new Set(rows.map((r) => r.key)).size).toBe(rows.length);
    expect(rows[0]).toMatchObject({ name: stock[0]?.name, price: stock[0]?.price });
    expect(rows.find((r) => 'magic' in r.buys)?.text.length).toBeGreaterThan(0);
    expect(rows.filter((r) => r.name.startsWith('Grimoire'))[0]?.text[0]).toMatch(/^A mage/);
    expect(rows.at(-1)).toMatchObject({
      name: '$2,500 of cyber supplies',
      price: 2500,
      buys: { supplies: 2500 },
      text: ['$0 of supplies in the rig.'],
    });
  });

  it('lists what the crew could sell, with two of one thing kept apart', () => {
    const inventory = [
      { kind: 'weapon' as const, id: 'knife', quantity: 2 },
      { kind: 'weapon' as const, id: 'knife', quantity: 1 },
      modded('rifle', 'r1', [{ id: 'customized' }]),
      { kind: 'gear' as const, id: 'gone', quantity: 1 },
    ];
    const w = inTown([operator('a', { inventory })]);
    const rows = sellRows(ctx, w);
    expect(rows.map(sellLine)).toEqual([
      expect.stringMatching(/^a: Knife ×2 · \$/),
      expect.stringMatching(/^a: Knife · \$/),
      expect.stringMatching(/^a: Rifle \(Customized\) · \$/),
      'a: gone · $0',
    ]);
    expect(new Set(rows.map((r) => r.key)).size).toBe(4);
    expect(rows[2]?.sells).toEqual({ kind: 'weapon', id: 'rifle', serial: 'r1' });
  });

  it('lists unlinked magic, telling no one what an unknown item does, and grimoires', () => {
    const w = withMagic(inTown([operator('a', { inventory: [] })]));
    stow(ctx, w, 'knife-plus-1', true).linked = 'a';
    stow(ctx, w, 'ward-luck-1', true);
    stow(ctx, w, 'ward-luck-1', false);
    stowGrimoire(w, 'blast');
    stowGrimoire(w, 'gone');
    const rows = sellRows(ctx, w);
    expect(rows.map((r) => [r.name, r.text.length])).toEqual([
      [expect.any(String), 1],
      ['an unknown charm', 0],
      ['Grimoire of Blast', 2],
      ['Grimoire of gone', 0],
    ]);
    expect(rows.map(sellLine)[2]).toMatch(/^Grimoire of Blast · \$/);
    expect(sellRows(ctx, Object.assign(w, { magic: false }))).toEqual([]);
  });

  it('puts a price in what it’s paid in', () => {
    expect(payText(ctx, 95, 'bullets')).toBe('95 bullets');
    expect(payText(ctx, 95, 'scrap')).toBe('10 scrap');
    expect(payText(ctx, 1950, 'credits')).toBe('$1,950 credits');
  });
});
