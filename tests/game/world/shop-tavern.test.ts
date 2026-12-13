import { describe, expect, it } from 'vitest';
import {
  addLoot,
  buy,
  exchangeLoot,
  giveItem,
  listedPrice,
  sell,
  sellPrice,
  setLocation,
  shopPrice,
} from '../../../src/game/world/shop.ts';
import { bench, catchUpXp, inWorld, recruit, rejoin } from '../../../src/game/world/tavern.ts';
import { wipe } from '../../../src/game/world/town.ts';
import { addNpc, freeSlot } from '../../../src/game/world/npcs.ts';
import { projectText } from '../../../src/render/crafting-view.ts';
import type { World } from '../../../src/game/world/types.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';
import { inventoryErrors } from '../../../src/game/character/equipment.ts';
import { findPeople } from '../../../src/game/character/people.ts';
import type { InventoryEntry } from '../../../src/game/character/items.ts';
import type { People } from '../../../src/data/schemas/index.ts';
import { data, fullShop, member, starter, world, encounter } from './helpers.ts';

const rich = () => {
  const w = world();
  w.purse = 1000;
  return w;
};
const thugs = encounter([['thug-or-militia']]);

describe('the shop (SRD 3.0 prices)', () => {
  it('lists SRD prices and the surcharge past the spending threshold', () => {
    const w = rich();
    expect(listedPrice(data, 'mail-shirt')).toBe(250);
    expect(listedPrice(data, 'candle')).toBe(0.1);
    expect(() => listedPrice(data, 'club')).toThrow("club isn't for sale");
    w.towns.westhold = { spent: 1500, looted: 0, since: 0 };
    expect(shopPrice(w, data, 'crowbar')).toBe(4);
    w.towns.westhold = { spent: 3000, looted: 0, since: 0 };
    expect(shopPrice(w, data, 'crowbar')).toBe(6);
  });

  it('sells stowed, sized goods to a member, stacking repeats', () => {
    const w = rich();
    expect(buy(w, fullShop, 'm-0', 'crowbar')).toEqual({ ok: true });
    expect(buy(w, fullShop, 'm-0', 'crowbar')).toEqual({ ok: true });
    expect(buy(w, fullShop, 'm-0', 'mail-shirt')).toEqual({ ok: true });
    const inv = member(w, 'Snag').character.inventory;
    expect(inv.slice(-2)).toEqual([
      { id: 'crowbar', quantity: 2, location: 'stowed' },
      { id: 'mail-shirt', quantity: 1, location: 'stowed', small: true },
    ]);
    expect(w.purse).toBe(742);
    expect(w.towns.westhold?.spent).toBe(258);
  });

  it("sells armor in either size at the standard price (Small armor, Sam's call)", () => {
    const w = rich();
    expect(buy(w, fullShop, 'm-2', 'mail-shirt', 'small')).toEqual({ ok: true });
    expect(buy(w, fullShop, 'm-0', 'mail-shirt', 'standard')).toEqual({ ok: true });
    expect(w.purse).toBe(500);
    const lirael = member(w, 'Lirael').character.inventory;
    expect(lirael.at(-1)).toEqual({
      id: 'mail-shirt',
      quantity: 1,
      location: 'stowed',
      small: true,
    });
    const snag = member(w, 'Snag').character.inventory;
    expect(snag.at(-1)).toEqual({ id: 'mail-shirt', quantity: 1, location: 'stowed' });
  });

  it('carries small armor to a small member, who can wear it', () => {
    const w = rich();
    buy(w, fullShop, 'm-2', 'mail-shirt', 'small');
    const idx = member(w, 'Lirael').character.inventory.length - 1;
    expect(giveItem(w, data, 'm-2', idx, 'm-0')).toEqual({ ok: true });
    const snag = member(w, 'Snag').character.inventory;
    expect(snag.at(-1)).toEqual({ id: 'mail-shirt', quantity: 1, location: 'stowed', small: true });
    const snagPeople = member(w, 'Snag').character.people;
    const goblinPeople = findPeople(data, snagPeople) as People;
    expect(
      inventoryErrors(
        data,
        [{ ...snag.at(-1), location: 'worn' }] as InventoryEntry[],
        goblinPeople,
      ),
    ).toEqual([]);
    expect(buy(w, fullShop, 'm-2', 'crowbar', 'small')).toEqual({
      ok: false,
      reason: "Crowbar isn't sold small.",
    });
  });

  it('refuses goods too heavy to carry, or too dear', () => {
    const w = rich();
    expect(buy(w, fullShop, 'm-3', 'rations-one-week')).toEqual({ ok: true });
    expect(buy(w, fullShop, 'm-3', 'rations-one-week')).toEqual({
      ok: false,
      reason: "Fizzwick can't carry that much",
    });
    w.purse = 3;
    expect(buy(w, fullShop, 'm-0', 'crowbar')).toEqual({
      ok: false,
      reason: 'That costs 4 crowns.',
    });
    member(w, 'Snag').dead = true;
    expect(() => buy(w, fullShop, 'm-0', 'crowbar')).toThrow('no living party member m-0');
  });

  it('buys back gear at half price, one at a time', () => {
    const w = rich();
    const snag = member(w, 'Snag');
    snag.character = {
      ...snag.character,
      inventory: [
        { id: 'crowbar', quantity: 2, location: 'stowed' },
        { id: 'club', quantity: 1, location: 'readied' },
      ],
    };
    expect(sellPrice(world(), data, { id: 'crowbar', quantity: 2, location: 'stowed' })).toBe(2);
    expect(sell(w, data, 'm-0', 0)).toEqual({ ok: true });
    expect(snag.character.inventory[0]).toEqual({ id: 'crowbar', quantity: 1, location: 'stowed' });
    expect(sell(w, data, 'm-0', 0)).toEqual({ ok: true });
    expect(snag.character.inventory).toEqual([{ id: 'club', quantity: 1, location: 'readied' }]);
    expect(w.purse).toBe(1004);
    expect(sell(w, data, 'm-0', 0)).toEqual({ ok: false, reason: 'No one here will buy that.' });
    expect(() => sell(w, data, 'm-0', 5)).toThrow('no inventory line 5');
  });

  it('moves gear between worn, readied, and stowed within the limits', () => {
    const w = rich();
    buy(w, fullShop, 'm-1', 'mail-shirt');
    const grukk = member(w, 'Grukk');
    const shirt = grukk.character.inventory.length - 1;
    expect(setLocation(w, data, 'm-1', shirt, 'worn')).toMatchObject({ ok: false });
    expect(setLocation(w, data, 'm-1', 1, 'stowed')).toEqual({ ok: true });
    expect(setLocation(w, data, 'm-1', shirt, 'worn')).toEqual({ ok: true });
    expect(grukk.character.inventory[shirt]?.location).toBe('worn');
  });

  it('hands gear from one member to another', () => {
    const w = rich();
    const snag = member(w, 'Snag');
    snag.character = {
      ...snag.character,
      inventory: [
        ...snag.character.inventory,
        { id: 'crowbar', quantity: 2, location: 'stowed' },
        { id: 'rations-one-week', quantity: 2, location: 'stowed' },
      ],
    };
    expect(giveItem(w, data, 'm-0', 5, 'm-1')).toEqual({ ok: true });
    expect(snag.character.inventory[5]?.quantity).toBe(1);
    expect(giveItem(w, data, 'm-0', 5, 'm-1')).toEqual({ ok: true });
    expect(snag.character.inventory).toHaveLength(6);
    // Added to the crowbar Grukk carries already.
    expect(member(w, 'Grukk').character.inventory.at(-1)).toEqual({
      id: 'crowbar',
      quantity: 3,
      location: 'stowed',
    });
    expect(giveItem(w, data, 'm-0', 5, 'm-3')).toEqual({ ok: true });
    expect(giveItem(w, data, 'm-0', 5, 'm-3')).toEqual({
      ok: false,
      reason: "Fizzwick can't carry that much",
    });
    expect(() => giveItem(w, data, 'm-0', 9, 'm-1')).toThrow('no inventory line 9');
  });
});

describe('loot', () => {
  it('keeps one entry per die size, smallest first', () => {
    const w = world();
    addLoot(w, [{ count: 2, sides: 6 }]);
    addLoot(w, [
      { count: 1, sides: 4 },
      { count: 1, sides: 6 },
    ]);
    expect(w.loot).toEqual([
      { count: 1, sides: 4 },
      { count: 3, sides: 6 },
    ]);
  });

  it('rolls the dice into crowns, paying less past the loot threshold', () => {
    const w = world();
    expect(exchangeLoot(w, data)).toEqual({ rolled: 0, paid: 0 });
    addLoot(w, [{ count: 2, sides: 6 }]);
    w.rng = scriptedRng([6, 5]);
    expect(exchangeLoot(w, data)).toEqual({ rolled: 11, paid: 11 });
    expect(w).toMatchObject({ purse: 96, loot: [] });
    expect(w.log.at(-1)).toContain("The loot is worth 11 crowns; Rubblegate's traders pay 11.");
    w.towns.westhold = { spent: 0, looted: 750, since: 0 };
    addLoot(w, [{ count: 1, sides: 100 }]);
    w.rng = scriptedRng([75]);
    expect(exchangeLoot(w, data)).toEqual({ rolled: 75, paid: 67.5 });
    expect(w.towns.westhold?.looted).toBe(825);
  });

  it('sells fewer than all the loot dice when picked, keeping the rest', () => {
    const w = world();
    addLoot(w, [
      { count: 3, sides: 6 },
      { count: 2, sides: 8 },
    ]);
    w.rng = scriptedRng([4, 4]);
    expect(
      exchangeLoot(w, data, [
        { count: 2, sides: 6 },
        { count: 5, sides: 12 },
      ]),
    ).toEqual({ rolled: 8, paid: 8 });
    expect(w.loot).toEqual([
      { count: 1, sides: 6 },
      { count: 2, sides: 8 },
    ]);
    // A fraction of a die sells only the whole dice in it.
    w.rng = scriptedRng([5]);
    expect(exchangeLoot(w, data, [{ count: 1.5, sides: 8 }])).toEqual({ rolled: 5, paid: 5 });
    expect(w.loot).toEqual([
      { count: 1, sides: 6 },
      { count: 1, sides: 8 },
    ]);
    // Asking for more than is carried sells what there is.
    w.rng = scriptedRng([1, 2]);
    expect(
      exchangeLoot(w, data, [
        { count: 9, sides: 8 },
        { count: 1, sides: 6 },
      ]),
    ).toEqual({
      rolled: 3,
      paid: 3,
    });
    expect(w.loot).toEqual([]);
  });

  it('sells no more dice than are carried when a size is asked for twice', () => {
    const w = world();
    addLoot(w, [{ count: 5, sides: 6 }]);
    // Five dice, not ten: the two asks share the five carried.
    w.rng = scriptedRng([1, 1, 1, 1, 1]);
    const sale = exchangeLoot(w, data, [
      { count: 5, sides: 6 },
      { count: 5, sides: 6 },
    ]);
    expect(sale.rolled).toBe(5);
    expect(w.loot).toEqual([]);
  });
});

describe('the tavern', () => {
  it('benches a member, but keeps someone living in the party', () => {
    const w = world();
    expect(bench(w, data, 'm-2')).toEqual({ ok: true });
    expect(w.benched.map((m) => m.id)).toEqual(['m-2']);
    expect(w.members.map((m) => m.id)).toEqual(['m-0', 'm-1', 'm-3']);
    member(w, 'Snag').dead = true;
    member(w, 'Grukk').dead = true;
    expect(bench(w, data, 'm-3')).toEqual({
      ok: false,
      reason: 'Someone living must stay in the party.',
    });
    expect(bench(w, data, 'm-0')).toEqual({ ok: true });
    expect(() => bench(w, data, 'm-9')).toThrow('no party member m-9');
  });

  it('brings a benched member back into the first free slot', () => {
    const w = world();
    bench(w, data, 'm-0');
    // Grukk closes up into Snag's slot, leaving the next one free.
    expect(member(w, 'Grukk')).toMatchObject({ row: 0, column: 0 });
    expect(freeSlot(w, true)).toEqual({ row: 0, column: 1 });
    expect(rejoin(w, data, 'm-0')).toEqual({ ok: true });
    expect(member(w, 'Snag')).toMatchObject({ row: 0, column: 1 });
    expect(() => rejoin(w, data, 'm-0')).toThrow('no benched member m-0');
    w.encounter = thugs;
    expect(rejoin(w, data, 'm-0')).toEqual({ ok: false, reason: 'Settle the encounter first.' });
  });

  it('recruits roster characters with catch-up XP and pools their crowns', () => {
    const w = world();
    for (const m of w.members) m.character = { ...m.character, xp: 6 };
    member(w, 'Snag').character = { ...member(w, 'Snag').character, xp: 4.5 };
    bench(w, data, 'm-1');
    expect(catchUpXp(w)).toBe(4.5);
    const newcomer = { ...starter('grukk'), id: 'char-00000000feedbeef', crowns: 12 };
    member(w, 'Lirael').id = 'm-4';
    expect(inWorld(w, newcomer.id)).toBe(false);
    expect(recruit(w, data, newcomer, 'defend')).toEqual({ ok: true });
    const joined = w.members.at(-1);
    expect(joined).toMatchObject({ id: 'm-5', row: 0, column: 1, defaultAction: 'defend' });
    expect(joined?.character).toMatchObject({ xp: 4.5, crowns: 0 });
    expect(w.purse).toBe(97);
    expect(recruit(w, data, newcomer, 'auto')).toEqual({
      ok: false,
      reason: 'Grukk is already in this world.',
    });
  });

  it('gathers a whole new party after the old one fell, at the newcomers’ own XP', () => {
    const w = world();
    const lostSnag = member(w, 'Snag').character;
    for (const m of w.members) m.character = { ...m.character, xp: 9 };
    wipe(w, data);
    expect(w.members).toEqual([]);
    expect(catchUpXp(w)).toBe(0);
    expect(inWorld(w, lostSnag.id)).toBe(true);
    expect(recruit(w, data, lostSnag, 'auto')).toEqual({
      ok: false,
      reason: "Snag was lost when the party fell, and can't come back.",
    });
    const fresh = { ...starter('grukk'), id: 'char-00000000feedface', xp: 1 };
    expect(recruit(w, data, fresh, 'auto')).toEqual({ ok: true });
    expect(w.members.map((m) => m.character.xp)).toEqual([1]);
    expect(w.members[0]).toMatchObject({ row: 0, column: 0 });
  });

  it('clears what the fallen party had going, and never hands out a fallen lead’s id', () => {
    const w = world();
    bench(w, data, 'm-3');
    const work = { kind: 'gear' as const, item: 'axe-war', quality: 'normal' as const };
    const at = { daysLeft: 3, town: w.lastTown };
    w.projects.push({ ...work, ...at, crafter: 'm-0', staying: false });
    w.projects.push({ ...work, ...at, crafter: 'm-3', staying: true });
    Object.assign(addNpc(w, data, 'beast', 'herd-beast', 'herd-beast', 'Bess', true) ?? {}, {
      master: 'm-1',
    });
    addNpc(w, data, 'hireling', 'guard', 'thug-or-militia', 'Pell', true);
    const horse = { type: 'horse', hp: 5, maxHp: 5, inventory: [] };
    w.mounts.push({ ...horse, id: 'mount-0', name: 'Dun', rider: 'm-1' });
    w.mounts.push({ ...horse, id: 'mount-1', name: 'Bay', rider: null });
    const working = { working: 'w', town: w.lastTown, daysLeft: 9, away: 0 };
    w.workings.push({ ...working, lead: 'm-0', done: null });
    w.workings.push({ ...working, lead: 'm-1', done: 0 });
    w.workings.push({ ...working, lead: 'm-3', done: null });
    const lost = w.projects[0] as World['projects'][number];
    wipe(w, data);
    expect(w.projects.map((p) => p.crafter)).toEqual(['m-3']);
    // A fallen lead's Working under way goes; one standing stays.
    expect(w.workings.map((s) => s.lead)).toEqual(['m-1', 'm-3']);
    expect(w.npcs.map((n) => n.name)).toEqual(['Pell']);
    expect(w.mounts.map((m) => m.rider)).toEqual([null, null]);
    expect(projectText(w, data, lost)).toBe('A lost crafter: Axe, War, 3 days left');
    for (const n of [5, 6]) {
      const c = { ...starter('snag'), id: `char-0000000${n}0000000${n}` };
      expect(recruit(w, data, c, 'auto')).toEqual({ ok: true });
    }
    expect(w.members.map((m) => m.id)).toEqual(['m-2', 'm-4']);
  });

  it('holds six PCs', () => {
    const w = world();
    for (const n of [5, 6]) {
      const c = { ...starter('snag'), id: `char-0000000${n}0000000${n}` };
      expect(recruit(w, data, c, 'auto')).toEqual({ ok: true });
    }
    const extra = { ...starter('snag'), id: 'char-0000000700000007' };
    expect(recruit(w, data, extra, 'auto')).toEqual({
      ok: false,
      reason: 'A party holds 6 PCs.',
    });
    w.members = [
      ...w.members,
      ...w.members.slice(0, 2).map((m, i) => ({ ...m, row: 1, column: 2 + i })),
    ];
    expect(freeSlot(w, true)).toBeNull();
  });
});

describe('buying into a pack that already has a magic copy (#3)', () => {
  it('keeps a plain purchase on its own line, apart from a +2 copy', () => {
    const w = world();
    const m = member(w, 'Snag');
    m.character = {
      ...m.character,
      inventory: [{ id: 'crowbar', quantity: 1, location: 'stowed', bonus: 2 }],
    };
    expect(buy(w, fullShop, m.id, 'crowbar')).toEqual({ ok: true });
    const bonuses = m.character.inventory
      .filter((e) => e.id === 'crowbar')
      .map((e) => [e.quantity, e.bonus ?? 0])
      .sort();
    expect(bonuses).toEqual([
      [1, 0],
      [1, 2],
    ]);
  });
});
