import { describe, expect, it } from 'vitest';
import { giveGear, loadAfterGift } from '../../../src/game/world/inventory.ts';
import { memberLoad } from '../../../src/game/world/party-load.ts';
import type { InventoryEntry } from '../../../src/game/character/items.ts';
import type { World } from '../../../src/game/world/types.ts';
import { giftChoices } from '../../../src/render/inventory-view.ts';
import { data, encounter, member, world } from './helpers.ts';

const line = (id: string, quantity = 1): InventoryEntry => ({ id, quantity, location: 'stowed' });
const hold = (w: World, name: string, ...inventory: InventoryEntry[]) => {
  const m = member(w, name);
  m.character = { ...m.character, inventory };
  return m;
};

describe('the load after a gift', () => {
  it('is what the gift then comes to, for a whole line and part of one, stash and all', () => {
    for (const quantity of [1, 4, 7]) {
      const w = world();
      // Loot enough that the stash settles differently once a pack changes.
      w.loot = [{ count: 18, sides: 6 }];
      const from = hold(w, 'Snag', line('dagger'), line('torch', 7));
      const to = member(w, 'Lirael');
      const before = structuredClone({ members: w.members, minutes: w.day, loot: w.loot });
      const planned = loadAfterGift(w, data, from.id, 1, to.id, quantity);
      expect({ members: w.members, minutes: w.day, loot: w.loot }).toEqual(before);
      expect(giveGear(w, data, from.id, 1, to.id, quantity)).toEqual({ ok: true });
      expect(planned).toEqual(memberLoad(w, data, to));
    }
  });

  it('refuses what the game refuses, for the same reason', () => {
    const w = world();
    const from = hold(w, 'Snag', line('dagger'), line('torch', 900));
    const to = member(w, 'Lirael');
    const both = (index: number, id: string, n: number) => {
      const planned = loadAfterGift(w, data, from.id, index, id, n);
      expect(giveGear(w, data, from.id, index, id, n)).toEqual({ ok: false, reason: planned });
      return planned;
    };
    expect(both(1, to.id, 900)).toBe("Lirael can't carry that much");
    expect(both(1, to.id, 901)).toBe('Choose from 1 to 900.');
    expect(both(9, to.id, 1)).toBe('There is no such item.');
    expect(both(1, from.id, 1)).toBe('Choose someone else in the party.');
    expect(both(1, 'nobody', 1)).toBe('Choose someone else in the party.');
    to.dead = true;
    expect(both(1, to.id, 1)).toBe('Choose someone else in the party.');
    w.encounter = encounter([['thug-or-militia']]);
    expect(both(1, 'nobody', 1)).toBe('Settle the encounter first.');
  });
});

describe('who could take a gift', () => {
  it('shows each living member’s load with it, a warning past the limits, or the reason not', () => {
    const w = world();
    w.rations = 0;
    const from = hold(w, 'Snag', line('torch', 900));
    for (const name of ['Grukk', 'Fizzwick']) hold(w, name);
    const lirael = hold(w, 'Lirael');
    member(w, 'Grukk').dead = true;
    expect(giftChoices(w, data, from.id, 0, 3).map((g) => [g.name, g.warning])).toEqual([
      ['Lirael', null],
      ['Fizzwick', null],
    ]);
    const { readiedLimit, stowedLimit } = memberLoad(w, data, lirael);
    const choice = (n: number) =>
      giftChoices(w, data, from.id, 0, n).find((g) => g.id === lirael.id);
    expect(choice(3)?.load).toBe(`Readied 0/${readiedLimit}, Stowed 1/${stowedLimit}`);
    // Torches bundle three to an item.
    expect(choice((stowedLimit + 1) * 3)).toEqual({
      id: lirael.id,
      name: 'Lirael',
      load: `Readied 0/${readiedLimit}, Stowed ${stowedLimit + 1}/${stowedLimit}`,
      warning: 'Overloaded by 1',
      ask: null,
    });
    expect(choice(900)).toMatchObject({
      load: null,
      warning: "Lirael can't carry that much",
      ask: null,
    });
  });

  it('asks first when the party stash would leave the taker unable to move', () => {
    const w = world();
    w.rations = 0;
    const from = hold(w, 'Snag', line('torch', 60));
    for (const name of ['Grukk', 'Fizzwick']) member(w, name).dead = true;
    const lirael = hold(w, 'Lirael');
    const { stowedLimit } = memberLoad(w, data, lirael);
    const choice = () => giftChoices(w, data, from.id, 0, 9).find((g) => g.id === lirael.id);
    expect(choice()?.ask).toBeNull();
    w.loot = [{ count: stowedLimit * 9, sides: 6 }];
    expect(choice()?.warning).toMatch(/^Too heavy to move by /);
    expect(choice()?.ask).toBe('Lirael will be too heavy to move. Give anyway?');
    expect(giveGear(w, data, from.id, 0, lirael.id, 9)).toEqual({ ok: true });
  });
});
