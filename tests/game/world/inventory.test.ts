import { describe, expect, it } from 'vitest';
import { putLine } from '../../../src/game/character/stacks.ts';
import { dropGear, giveGear, moveGear } from '../../../src/game/world/inventory.ts';
import { giftChoices, inventoryView } from '../../../src/render/inventory-view.ts';
import { below } from '../dungeon/helpers.ts';
import { data, encounter, member, world } from './helpers.ts';

const line = (w: ReturnType<typeof world>, name: string, id: string) =>
  member(w, name).character.inventory.findIndex((e) => e.id === id);

describe('managing gear (Phase 17)', () => {
  it('moves a whole line or part of a stack, joining like with like', () => {
    const w = world();
    const snag = member(w, 'Snag');
    const dagger = line(w, 'Snag', 'dagger');
    expect(moveGear(w, data, snag.id, dagger, 'stowed', 1)).toEqual({ ok: true });
    expect(snag.character.inventory.find((e) => e.id === 'dagger')?.location).toBe('stowed');
    // Two stowed daggers become one line; readying one splits it again.
    snag.character = {
      ...snag.character,
      inventory: putLine(snag.character.inventory, {
        id: 'dagger',
        quantity: 1,
        location: 'stowed',
      }),
    };
    const pair = line(w, 'Snag', 'dagger');
    expect(snag.character.inventory[pair]?.quantity).toBe(2);
    expect(moveGear(w, data, snag.id, pair, 'readied', 1)).toEqual({ ok: true });
    const daggers = snag.character.inventory.filter((e) => e.id === 'dagger');
    expect(daggers.map((e) => [e.location, e.quantity])).toEqual([
      ['stowed', 1],
      ['readied', 1],
    ]);
  });

  it('refuses moves that break the limits, bad counts, and a pending encounter', () => {
    const w = world();
    const snag = member(w, 'Snag');
    const dagger = line(w, 'Snag', 'dagger');
    expect(moveGear(w, data, snag.id, dagger, 'readied', 1)).toEqual({
      ok: false,
      reason: 'It is already there.',
    });
    expect(moveGear(w, data, snag.id, dagger, 'stowed', 2)).toEqual({
      ok: false,
      reason: 'Choose from 1 to 1.',
    });
    expect(moveGear(w, data, snag.id, 99, 'stowed', 1)).toEqual({
      ok: false,
      reason: 'There is no such item.',
    });
    // Wearing a dagger is no armor.
    expect(moveGear(w, data, snag.id, dagger, 'worn', 1).ok).toBe(false);
    w.encounter = encounter([['thug-or-militia']]);
    expect(moveGear(w, data, snag.id, dagger, 'stowed', 1)).toEqual({
      ok: false,
      reason: 'Settle the encounter first.',
    });
  });

  it('hands gear to another living member, who stows it', () => {
    const w = world();
    const [snag, grukk] = [member(w, 'Snag'), member(w, 'Grukk')];
    const dagger = line(w, 'Snag', 'dagger');
    expect(giveGear(w, data, snag.id, dagger, snag.id, 1).ok).toBe(false);
    grukk.dead = true;
    expect(giveGear(w, data, snag.id, dagger, grukk.id, 1)).toEqual({
      ok: false,
      reason: 'Choose someone else in the party.',
    });
    grukk.dead = false;
    expect(giveGear(w, data, snag.id, dagger, grukk.id, 1)).toEqual({ ok: true });
    expect(snag.character.inventory.some((e) => e.id === 'dagger')).toBe(false);
    expect(
      grukk.character.inventory.filter((e) => e.id === 'dagger').map((e) => e.location),
    ).toContain('stowed');
    expect(giveGear(w, data, snag.id, 99, grukk.id, 1).ok).toBe(false);
    expect(giveGear(w, data, grukk.id, 0, 'nobody', 1).ok).toBe(false);
  });

  it('refuses a gift the receiver can’t carry', () => {
    const w = world();
    const [snag, fizz] = [member(w, 'Snag'), member(w, 'Fizzwick')];
    const heavy = { id: 'cuirass-and-greaves', quantity: 1, location: 'stowed' as const };
    snag.character = { ...snag.character, inventory: [...snag.character.inventory, heavy] };
    fizz.character = {
      ...fizz.character,
      attributes: {
        ...fizz.character.attributes,
        base: { ...fizz.character.attributes.base, str: 3 },
      },
    };
    const r = giveGear(w, data, snag.id, snag.character.inventory.length - 1, fizz.id, 1);
    expect(r).toEqual({ ok: false, reason: "Fizzwick can't carry that much" });
  });

  it('drops gear for good, and underground every change takes a turn', () => {
    const w = below();
    const snag = member(w, 'Snag');
    const turn = (w.dungeon as NonNullable<typeof w.dungeon>).turn;
    const dagger = line(w, 'Snag', 'dagger');
    expect(dropGear(w, data, snag.id, dagger, 1)).toEqual({ ok: true });
    expect(snag.character.inventory.some((e) => e.id === 'dagger')).toBe(false);
    expect(w.log.join('\n')).toContain('Snag leaves behind Dagger.');
    expect((w.dungeon as NonNullable<typeof w.dungeon>).turn).toBe(turn + 1);
    expect(dropGear(w, data, snag.id, 99, 1).ok).toBe(false);
    snag.character = {
      ...snag.character,
      inventory: [...snag.character.inventory, { id: 'torch', quantity: 3, location: 'stowed' }],
    };
    dropGear(w, data, snag.id, snag.character.inventory.length - 1, 2);
    expect(w.log.join('\n')).toContain('Snag leaves behind Torch × 2.');
    expect(snag.character.inventory.at(-1)?.quantity).toBe(1);
    snag.character = {
      ...snag.character,
      inventory: [{ id: 'lost-thing', quantity: 1, location: 'stowed' }],
    };
    dropGear(w, data, snag.id, 0, 1);
    expect(w.log.join('\n')).toContain('Snag leaves behind lost-thing.');
  });
});

describe('stacking and lightening (review fixes)', () => {
  it('joins lines alike whatever their key order, and never unlike ones', () => {
    const a = { id: 'spear-light', quantity: 1, location: 'stowed' as const };
    const reordered = {
      location: 'stowed' as const,
      quantity: 2,
      id: 'spear-light',
      small: undefined,
    };
    expect(putLine([a], reordered)).toEqual([{ ...a, quantity: 3 }]);
    const modded = { ...a, mods: [{ id: 'customized', components: ['b', 'a'] }] };
    expect(putLine([a], modded)).toHaveLength(2);
    const sameMods = { ...a, mods: [{ id: 'customized', components: ['a', 'b'] }] };
    expect(putLine([modded], sameMods)).toHaveLength(1);
    for (const extra of [
      { serial: 'S1' },
      { maker: 'Hagen' },
      { bonus: 1 },
      { upkeep: 2 },
      { quality: 'mastercrafted' as const },
    ])
      expect(putLine([a], { ...a, ...extra })).toHaveLength(2);
  });

  it('lets a member too heavy to move shift gear that lightens the load', () => {
    const w = world();
    const fizz = member(w, 'Fizzwick');
    const c = fizz.character;
    fizz.character = {
      ...c,
      attributes: {
        ...c.attributes,
        base: { ...c.attributes.base, str: 3 },
        people: {},
        background: {},
        advancement: {},
      },
      inventory: [
        { id: 'dagger', quantity: 4, location: 'readied' },
        { id: 'dagger', quantity: 1, location: 'stowed' },
      ],
    };
    // Readied 4 of 1 and Stowed 1 of 3: too heavy. Stowing one dagger lightens it.
    expect(moveGear(w, data, fizz.id, 0, 'stowed', 1)).toEqual({ ok: true });
    // Readying one back makes it heavier again, and is refused.
    const stowed = fizz.character.inventory.findIndex((e) => e.location === 'stowed');
    expect(moveGear(w, data, fizz.id, stowed, 'readied', 1)).toEqual({
      ok: false,
      reason: "Fizzwick can't carry that much",
    });
  });
});

describe('the inventory view', () => {
  it('shows each line’s encumbrance, the load, who could take it, and what blocks or costs', () => {
    const w = world();
    const snag = member(w, 'Snag');
    const v = inventoryView(w, data, snag.id);
    expect(v?.name).toBe('Snag');
    expect(v?.lines.find((l) => l.name === 'Dagger')).toMatchObject({
      location: 'readied',
      quantity: 1,
      encumbrance: 1,
    });
    expect(giftChoices(w, data, snag.id, 0, 1).map((o) => o.name)).toEqual([
      'Grukk',
      'Lirael',
      'Fizzwick',
    ]);
    expect(v).toMatchObject({ blocked: null, costsTurn: false });
    expect(inventoryView(w, data, 'nobody')).toBeNull();
    w.encounter = encounter([['thug-or-militia']]);
    expect(inventoryView(w, data, snag.id)?.blocked).toBe('Settle the encounter first.');
    expect(inventoryView(below(), data, snag.id)?.costsTurn).toBe(true);
    // An item the content has lost is shown by its id, with no weight.
    snag.character = {
      ...snag.character,
      inventory: [{ id: 'lost-thing', quantity: 1, location: 'stowed' }],
    };
    expect(inventoryView(w, data, snag.id)?.lines[0]).toMatchObject({
      name: 'lost-thing',
      encumbrance: 0,
    });
  });

  it('names barding, small armor, quality, mods, and a magic bonus on each line', () => {
    const w = world();
    const snag = member(w, 'Snag');
    snag.character = {
      ...snag.character,
      inventory: [
        { id: 'pieced-armor', quantity: 1, location: 'worn', barding: true },
        { id: 'pieced-armor', quantity: 1, location: 'stowed', small: true },
        {
          id: 'spear-light',
          quantity: 1,
          location: 'readied',
          quality: 'mastercrafted',
          bonus: 1,
          mods: [
            { id: 'customized', components: [] },
            { id: 'lost-mod', components: [] },
          ],
        },
      ],
    };
    expect(inventoryView(w, data, snag.id)?.lines.map((l) => l.name)).toEqual([
      'Pieced Armor (barding)',
      'Pieced Armor (small)',
      'Spear, Light +1 (mastercrafted, Customized, lost-mod)',
    ]);
  });

  it('tells what is made to be worn, whoever it fits', () => {
    const w = world();
    const snag = member(w, 'Snag');
    const ids = ['great-armor', 'small-shield', 'clothes-fine', 'torch', 'rations-one-week'];
    const inventory = [...ids, 'dagger', 'scroll', 'lost-thing'].map((id) => ({
      id,
      quantity: 1,
      location: 'stowed' as const,
    }));
    snag.character = { ...snag.character, inventory };
    const wearable = inventoryView(w, data, snag.id)?.lines.filter((l) => l.wearable);
    expect(wearable?.map((l) => l.index)).toEqual([0, 1, 2]);
    // Anything else is refused as worn; what doesn't fit is refused for its size.
    for (const index of [3, 4, 5])
      expect(moveGear(w, data, snag.id, index, 'worn', 1)).toMatchObject({
        reason: expect.stringContaining("can't be worn"),
      });
  });

  it('shows each place in order, with the bars and the stash’s share', () => {
    const w = world();
    w.rations = 0;
    w.loot = [{ count: 2, sides: 6 }];
    const snag = member(w, 'Snag');
    // Only Snag can carry the loot.
    w.members = [snag];
    snag.character = {
      ...snag.character,
      inventory: [
        { id: 'crowbar', quantity: 1, location: 'stowed' },
        { id: 'large-shield', quantity: 1, location: 'worn' },
        { id: 'dagger', quantity: 1, location: 'stowed' },
        { id: 'spear-light', quantity: 1, location: 'readied' },
      ],
    };
    const v = inventoryView(w, data, snag.id);
    expect(v?.lines.map((l) => l.index)).toEqual([0, 1, 2, 3]);
    expect(v?.places.map((p) => [p.location, p.lines.map((l) => l.index)])).toEqual([
      ['worn', [1]],
      ['readied', [3]],
      ['stowed', [2, 0]],
    ]);
    expect(v?.stash).toBe(2);
    expect(v?.places.map((p) => p.bar?.note)).toEqual([
      undefined,
      'Includes 1 worn',
      'Includes 2 of the party stash',
    ]);
    expect(v?.places[2]?.bar?.text).toBe(
      `4 of ${v?.load.stowedLimit}, ${Number(v?.load.stowedLimit) - 4} free`,
    );
    expect(v?.over).toBeNull();
    const many = (location: 'readied' | 'stowed', over: number, limit: number | undefined) => ({
      id: 'crowbar',
      quantity: Number(limit) + over,
      location,
    });
    w.loot = [];
    snag.character = {
      ...snag.character,
      inventory: [many('readied', 1, v?.load.readiedLimit), many('stowed', 1, v?.load.stowedLimit)],
    };
    expect(inventoryView(w, data, snag.id)?.over).toBe('Overloaded by 2 in all');
  });
});
