import { describe, expect, it } from 'vitest';
import { hike } from '../../../src/game/world/activities.ts';
import { hire } from '../../../src/game/world/hire.ts';
import { carriers, stowWith } from '../../../src/game/world/loads.ts';
import { memberSheet } from '../../../src/game/world/members.ts';
import { buyMount } from '../../../src/game/world/mounts.ts';
import {
  leaveComponent,
  leaveDie,
  memberLoad,
  partyLoad,
  pickUp,
  roomFor,
  stashWeight,
} from '../../../src/game/world/party-load.ts';
import { addLoot } from '../../../src/game/world/shop.ts';
import { winnings } from '../../../src/game/world/winnings.ts';
import type { Member, World } from '../../../src/game/world/types.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';
import { data, member, world as stocked } from './helpers.ts';

/** A world with no food on hand, so the stash weighs only what each test puts in it. */
function world(faces?: number[]): World {
  const w = stocked(faces);
  w.rations = 0;
  return w;
}

const own = (m: Member) => memberSheet(data, m).equipment.load;
const room = (m: Member) => own(m).stowedLimit - own(m).stowed;
const margin = (m: Member) => Math.floor(memberSheet(data, m).scores.str / 2) - own(m).excess;
const total = (w: World, f: (m: Member) => number) => w.members.reduce((s, m) => s + f(m), 0);

describe('the party stash’s weight (docs/rules-adaptation.md, Party stash)', () => {
  it('weighs one Stowed item per loot die and half per component', () => {
    const w = world();
    expect(stashWeight(w, data)).toBe(0);
    w.loot = [
      { count: 2, sides: 6 },
      { count: 1, sides: 8 },
    ];
    w.components = { 'beast-hide': 2, ironwood: 1 };
    expect(stashWeight(w, data)).toBe(4.5);
    expect(partyLoad(w, data)).toMatchObject({ weight: 4.5, overflow: 0 });
  });

  it('carries the rations die by its size (Sam’s call: Water and fuel)', () => {
    const w = world();
    for (const [die, weight] of [
      [12, 4],
      [10, 3],
      [8, 2],
      [6, 1],
      [4, 1],
      [0, 0],
    ] as const) {
      w.rations = die;
      expect(stashWeight(w, data)).toBe(weight);
    }
  });

  it('fills porters and mounts first, then the PCs with the most room', () => {
    const w = world([4, 4, 4]);
    w.purse = 1000;
    hire(w, data, 'porter');
    buyMount(w, data, 'riding-goat');
    w.loot = [{ count: 12 + 15 + 1, sides: 6 }];
    const p = partyLoad(w, data);
    expect(p.shares['npc-0']).toBe(12);
    expect(p.shares['mount-0']).toBe(15);
    const roomiest = [...w.members].sort((a, b) => room(b) - room(a))[0] as Member;
    expect(p.shares[roomiest.id]).toBe(1);
    // Underground the mounts wait outside, so the PCs carry their part.
    w.dungeon = {} as World['dungeon'];
    expect(partyLoad(w, data).shares['mount-0']).toBeUndefined();
  });

  it('gives other hirelings 3 of the stash after porters, but none of the party’s gear', () => {
    const w = world();
    w.purse = 1000;
    hire(w, data, 'guard');
    hire(w, data, 'porter');
    buyMount(w, data, 'riding-goat');
    const [guard, porter] = w.npcs.map((n) => n.id) as [string, string];
    w.loot = [{ count: 12 + 3 + 1, sides: 6 }];
    expect(partyLoad(w, data).shares).toEqual({ [porter]: 12, [guard]: 3, 'mount-0': 1 });
    expect(carriers(w, data).map((c) => c.holder.id)).toEqual([porter, 'mount-0']);
    const snag = member(w, 'Snag');
    expect(() => stowWith(w, data, snag.id, 0, guard)).toThrow(`no carrier ${guard}`);
    w.dungeon = {} as World['dungeon'];
    expect(partyLoad(w, data).shares[guard]).toBe(3);
    // Before pack beasts, whoever joined first.
    const v = world();
    v.purse = 1000;
    buyMount(v, data, 'pack-bison');
    hire(v, data, 'guard');
    v.loot = [{ count: 4, sides: 6 }];
    expect(partyLoad(v, data).shares).toEqual({ 'npc-0': 1, 'npc-1': 3 });
  });

  it('spills into Overloaded margins, then shows the rest on the strongest PC', () => {
    const w = world();
    const free = total(w, (m) => Math.max(0, room(m)));
    const spare = total(w, (m) => Math.max(0, margin(m)));
    w.loot = [{ count: free + spare + 3, sides: 4 }];
    const p = partyLoad(w, data);
    expect(p.overflow).toBe(3);
    const strongest = [...w.members].sort((a, b) => margin(b) - margin(a))[0] as Member;
    expect(memberLoad(w, data, strongest, p).state).toBe('too-heavy');
    for (const m of w.members.filter((x) => x !== strongest))
      expect(memberLoad(w, data, m, p).state).toBe(margin(m) > 0 ? 'overloaded' : 'ok');
    // The dead carry nothing.
    const snag = member(w, 'Snag');
    snag.dead = true;
    expect(partyLoad(w, data).shares[snag.id]).toBeUndefined();
  });

  it('adds a member’s share to their own Stowed load', () => {
    const w = world();
    const lirael = member(w, 'Lirael');
    w.loot = [{ count: 2, sides: 6 }];
    const share = partyLoad(w, data).shares[lirael.id] ?? 0;
    expect(memberLoad(w, data, lirael).stowed).toBe(own(lirael).stowed + share);
  });
});

describe('picking up loot (Party stash)', () => {
  /** A party with exactly `left` Stowed items of room past every margin. */
  function nearlyFull(left: number): World {
    const w = world();
    const free = total(w, (m) => Math.max(0, room(m))) + total(w, (m) => Math.max(0, margin(m)));
    w.loot = [{ count: free - left, sides: 4 }];
    return w;
  }

  it('keeps everything that fits', () => {
    const w = world();
    pickUp(w, data, () => addLoot(w, [{ count: 2, sides: 6 }]));
    expect(w.laden).toBeNull();
    expect(w.loot).toEqual([{ count: 2, sides: 6 }]);
  });

  it('keeps a pickup too heavy to carry, and waits on the party to choose', () => {
    const w = nearlyFull(2);
    pickUp(w, data, () => {
      addLoot(w, [
        { count: 1, sides: 12 },
        { count: 2, sides: 6 },
      ]);
      w.components = { 'beast-hide': 1 };
    });
    expect(w.laden).toEqual({
      dice: [6, 6, 12],
      components: ['beast-hide'],
      owe: 1.5,
      shared: [],
    });
    expect(w.log.at(-1)).toContain('the party must choose what to leave behind.');
  });

  it('leaves winnings it can’t carry for the party to choose, its shares waiting on it', () => {
    const w = nearlyFull(0);
    w.purse = 1000;
    hire(w, data, 'porter');
    w.loot = [{ count: (w.loot[0]?.count ?? 0) + 12, sides: 4 }];
    w.rng = scriptedRng(Array<number>(20).fill(100));
    const lines = w.log.length;
    winnings(w, data, [['thug-or-militia']]);
    expect(w.log.slice(lines).join(' ')).toContain('of loot.');
    expect(w.log.at(-1)).toContain('must choose what to leave behind.');
    expect(w.laden?.dice.length).toBeGreaterThan(0);
    expect(w.laden?.shared).toEqual(w.laden?.dice);
    expect(w.npcs[0]?.owed).toBe(0);
  });

  it('shows the whole overflow on the strongest PC when no one has any margin left', () => {
    const w = world();
    for (const m of w.members) if (m.character.name !== 'Snag') m.dead = true;
    const snag = member(w, 'Snag');
    while (margin(snag) > 0) {
      const wood = { id: 'firewood-one-nights-fire', quantity: 1, location: 'stowed' as const };
      snag.character = { ...snag.character, inventory: [...snag.character.inventory, wood] };
    }
    expect(room(snag)).toBeLessThan(0);
    w.loot = [{ count: 3, sides: 4 }];
    expect(partyLoad(w, data)).toEqual({ weight: 3, shares: { [snag.id]: 3 }, overflow: 3 });
  });

  it('tells whether one more component fits', () => {
    expect(roomFor(world(), data, 'beast-hide')).toBe(true);
    expect(roomFor(nearlyFull(0), data, 'beast-hide')).toBe(false);
  });
});

describe('leaving loot behind by hand', () => {
  it('drops one die or component at a time', () => {
    const w = world();
    w.loot = [{ count: 2, sides: 6 }];
    w.components = { ironwood: 1 };
    expect(leaveDie(w, data, 6)).toEqual({ ok: true });
    expect(w.loot).toEqual([{ count: 1, sides: 6 }]);
    expect(leaveDie(w, data, 6)).toEqual({ ok: true });
    expect(w.loot).toEqual([]);
    expect(leaveDie(w, data, 6)).toEqual({ ok: false, reason: 'No d6 to leave.' });
    expect(leaveComponent(w, data, 'ironwood')).toEqual({ ok: true });
    expect(w.components).toEqual({});
    expect(leaveComponent(w, data, 'ironwood')).toEqual({
      ok: false,
      reason: 'No ironwood heart to leave.',
    });
  });
});

describe('the stash on the march', () => {
  it('makes those it overloads save on entering a hex', () => {
    const march = (dice: number) => {
      const w = world();
      w.loot = dice > 0 ? [{ count: dice, sides: 4 }] : [];
      w.rng = { next: () => 0, int: (min: number) => min, state: () => [1, 1, 1, 1] } as never;
      w.destination = { col: 4, row: 8 };
      hike(w, data, null, false);
      return w.log.filter((l) => l.endsWith('staggers under the load.')).length;
    };
    const w = world();
    const free = total(w, (m) => Math.max(0, room(m)));
    expect(march(free)).toBe(0);
    expect(march(free + 1)).toBe(1);
  });
});
