import { describe, expect, it } from 'vitest';
import { enterDungeon, stairsHere, step, takeStairs } from '../../../src/game/dungeon/explore.ts';
import { campUnderground } from '../../../src/game/dungeon/time.ts';
import { boardCoach, coachQuarter } from '../../../src/game/world/coach.ts';
import { bindable } from '../../../src/game/world/companions.ts';
import { crossOver } from '../../../src/game/world/crossing.ts';
import { memberSheet } from '../../../src/game/world/members.ts';
import {
  ladenBy,
  ladenReason,
  leaveComponent,
  leaveDie,
  leaveNewSmallest,
  partyLoad,
  pickUp,
  stillLaden,
  TOO_LADEN,
} from '../../../src/game/world/party-load.ts';
import { passQuarter } from '../../../src/game/world/quarter.ts';
import { parseWorld, serializeWorld } from '../../../src/game/world/save.ts';
import { WORLD_MIGRATIONS } from '../../../src/game/world/save-migrations.ts';
import { addLoot } from '../../../src/game/world/shop.ts';
import { ladenView } from '../../../src/render/stash-view.ts';
import { wipe } from '../../../src/game/world/town.ts';
import { stopAfter, snapshot, travelOn } from '../../../src/game/world/travel-on.ts';
import type { Member, World } from '../../../src/game/world/types.ts';
import { openHighRoad, sigilEscape } from '../../../src/game/world/waygates.ts';
import { data, world as stocked } from './helpers.ts';
import { ranger } from './helpers-ranger.ts';

const own = (m: Member) => memberSheet(data, m).equipment.load;
const room = (m: Member) =>
  Math.max(0, own(m).stowedLimit - own(m).stowed) +
  Math.max(0, Math.floor(memberSheet(data, m).scores.str / 2) - own(m).excess);

/** A party with exactly `left` Stowed items of room past every margin, carrying only d4s. */
function nearlyFull(left: number, w = stocked()): World {
  w.rations = 0;
  const free = w.members.reduce((s, m) => s + room(m), 0);
  w.loot = [{ count: free - left, sides: 4 }];
  return w;
}

/** A party that picked up 1d12, 2d6, and beast hide with 2 items of room. */
function laden(): World {
  const w = nearlyFull(2);
  pickUp(w, data, () => {
    addLoot(w, [
      { count: 1, sides: 12 },
      { count: 2, sides: 6 },
    ]);
    w.components = { 'beast-hide': 1 };
  });
  return w;
}

describe('a pickup too heavy to carry (docs/rules-adaptation.md, Party stash)', () => {
  it('keeps a pickup that fits without asking', () => {
    const w = nearlyFull(2);
    pickUp(w, data, () => addLoot(w, [{ count: 2, sides: 6 }]));
    expect(w.laden).toBeNull();
    expect(ladenReason(w, data)).toBeNull();
  });

  it('keeps everything past capacity, and says how far over it is', () => {
    const w = laden();
    expect(w.loot.find((d) => d.sides === 12)?.count).toBe(1);
    expect(w.components).toEqual({ 'beast-hide': 1 });
    expect(ladenBy(w, data)).toBe(1.5);
    expect(ladenReason(w, data)).toBe(TOO_LADEN);
  });

  it('lets go once old dice left by hand bring the load back', () => {
    const w = laden();
    const lines = w.log.length;
    expect(leaveDie(w, data, 4)).toEqual({ ok: true });
    expect(w.laden).not.toBeNull();
    expect(leaveDie(w, data, 4)).toEqual({ ok: true });
    expect(w.laden).toBeNull();
    expect(w.log.slice(lines)).toEqual([
      expect.stringContaining('the party leaves behind a d4.'),
      expect.stringContaining('the party leaves behind a d4.'),
    ]);
    // Once it may move on, leaving more by hand is no longer noted.
    leaveDie(w, data, 4);
    expect(w.log).toHaveLength(lines + 2);
  });

  it('lets go once a component left by hand brings the load back', () => {
    const w = nearlyFull(0);
    pickUp(w, data, () => {
      w.components = { 'beast-hide': 1 };
    });
    expect(w.laden).toEqual({ dice: [], components: ['beast-hide'], owe: 0.5, shared: [] });
    expect(leaveComponent(w, data, 'beast-hide')).toEqual({ ok: true });
    expect(w.laden).toBeNull();
    expect(w.log.at(-1)).toContain('the party leaves behind beast hide.');
  });

  it('leaves the new pickup’s smallest dice, then its components, as before', () => {
    const w = laden();
    const before = w.loot[0]?.count;
    expect(leaveNewSmallest(w, data)).toEqual({ ok: true });
    expect(w.loot).toEqual([
      { count: before, sides: 4 },
      { count: 1, sides: 12 },
    ]);
    expect(w.components).toEqual({ 'beast-hide': 1 });
    expect(w.laden).toBeNull();
    expect(w.log.at(-1)).toContain(
      'Too laden to carry it all, the party leaves behind a d6, a d6.',
    );
    expect(leaveNewSmallest(w, data)).toEqual({
      ok: false,
      reason: 'The party carries all it picked up.',
    });
    // With no dice gained, components are left instead.
    const v = nearlyFull(0);
    pickUp(v, data, () => {
      v.components = { 'beast-hide': 1, ironwood: 1 };
    });
    leaveNewSmallest(v, data);
    expect(v.components).toEqual({});
    expect(v.log.at(-1)).toContain('leaves behind beast hide, ironwood heart.');
  });

  it('skips new ones already left by hand, and leaves nothing if nothing new is left', () => {
    const w = laden();
    w.loot = w.loot.filter((d) => d.sides !== 6);
    w.components = {};
    w.loot = [...w.loot, { count: 2, sides: 4 }];
    leaveNewSmallest(w, data);
    expect(w.loot.find((d) => d.sides === 12)).toBeUndefined();
    expect(w.log.at(-1)).toContain('leaves behind a d12.');
    const v = laden();
    v.loot = v.loot.filter((d) => d.sides === 4).map((d) => ({ ...d, count: d.count + 4 }));
    v.components = {};
    const lines = v.log.length;
    leaveNewSmallest(v, data);
    expect(v.laden).toBeNull();
    expect(v.log).toHaveLength(lines);
  });

  it('drops what is left by hand from what the pickup brought', () => {
    const w = laden();
    leaveComponent(w, data, 'beast-hide');
    expect(w.laden).toEqual({ dice: [6, 6, 12], components: [], owe: 1, shared: [] });
    expect(ladenView(w, data)?.fresh).toBe('1d12 + 2d6');
    // A d6 the party already had is like a new one; leaving the smallest then skips it.
    const v = nearlyFull(0);
    const d4s = v.loot[0]?.count as number;
    v.loot = [
      { count: d4s - 2, sides: 4 },
      { count: 2, sides: 6 },
    ];
    pickUp(v, data, () =>
      addLoot(v, [
        { count: 1, sides: 6 },
        { count: 1, sides: 12 },
      ]),
    );
    leaveDie(v, data, 6);
    expect(v.laden).toMatchObject({ dice: [12], components: [], owe: 1 });
    leaveNewSmallest(v, data);
    expect(v.loot).toEqual([
      { count: d4s - 2, sides: 4 },
      { count: 2, sides: 6 },
    ]);
  });

  it('leaves only what it gained, not weight it was already too heavy by', () => {
    const w = nearlyFull(-3);
    expect(partyLoad(w, data).overflow).toBe(3);
    pickUp(w, data, () => addLoot(w, [{ count: 1, sides: 8 }]));
    expect(w.laden?.owe).toBe(1);
    expect(ladenBy(w, data)).toBe(1);
    leaveNewSmallest(w, data);
    expect(w.loot).toEqual([{ count: w.loot[0]?.count, sides: 4 }]);
    expect(partyLoad(w, data).overflow).toBe(3);
  });

  it('joins a second pickup to the first, adding its own excess', () => {
    const w = laden();
    const lines = w.log.length;
    pickUp(w, data, () => addLoot(w, [{ count: 1, sides: 4 }]));
    expect(w.laden).toMatchObject({ dice: [4, 6, 6, 12], components: ['beast-hide'], owe: 2.5 });
    expect(ladenBy(w, data)).toBe(2.5);
    expect(w.log).toHaveLength(lines);
  });

  it('asks the party to leave no more when it grows heavier some other way', () => {
    const w = laden();
    const snag = w.members.find((m) => m.character.name === 'Snag') as Member;
    const wood = { id: 'firewood-one-nights-fire', quantity: 5, location: 'stowed' as const };
    snag.character = { ...snag.character, inventory: [...snag.character.inventory, wood] };
    const other = w.members.find((m) => m !== snag) as Member;
    other.dead = true;
    expect(partyLoad(w, data).overflow).toBeGreaterThan(1.5);
    expect(ladenBy(w, data)).toBe(1.5);
    // Leaving the pickup's own excess lets the party go, still too heavy.
    leaveDie(w, data, 4);
    expect(ladenBy(w, data)).toBe(0.5);
    leaveDie(w, data, 4);
    expect(w.laden).toBeNull();
    expect(partyLoad(w, data).overflow).toBeGreaterThan(0);
  });

  it('asks for no more than it takes to end the overload', () => {
    const w = laden();
    const count = w.loot.find((d) => d.sides === 4)?.count as number;
    w.loot = w.loot.map((d) => (d.sides === 4 ? { ...d, count: count - 1 } : d));
    expect(ladenBy(w, data)).toBe(0.5);
    expect(ladenReason(w, data)).toBe(TOO_LADEN);
    w.loot = w.loot.map((d) => (d.sides === 4 ? { ...d, count: count - 2 } : d));
    expect(ladenReason(w, data)).toBeNull();
    expect(stillLaden(w, data)).toBe(false);
  });

  it('lets go of a pickup the load has come back from some other way', () => {
    const w = laden();
    w.loot = [];
    expect(ladenReason(w, data)).toBeNull();
    expect(w.laden).not.toBeNull();
    expect(stillLaden(w, data)).toBe(false);
    expect(w.laden).toBeNull();
    // A stale one doesn't hold a later pickup to its baseline.
    const v = laden();
    v.loot = [];
    pickUp(v, data, () => addLoot(v, [{ count: 1, sides: 6 }]));
    expect(v.laden).toBeNull();
  });
});

describe('moving on while too laden', () => {
  it('refuses overland quarters, travel, the coach, the High Road, and the road between regions', () => {
    const w = laden();
    const lines = w.log.length;
    const purse = w.purse;
    expect(boardCoach(w, data, 'west-road')).toEqual({ ok: false, reason: TOO_LADEN });
    expect(w.purse).toBe(purse);
    expect(openHighRoad(w, data, 'x', 'eastmarch')).toEqual({ ok: false, reason: TOO_LADEN });
    expect(passQuarter(w, data, { kind: 'camp', activities: {} })).toBe(false);
    w.destination = { col: w.position.col + 2, row: w.position.row };
    expect(travelOn(w, data)).toEqual({ quarters: 0, stop: TOO_LADEN });
    w.coach = { route: 'x', to: 'y', path: [], checkedDay: null };
    expect(coachQuarter(w, data)).toBe(false);
    w.coach = null;
    w.position = { col: 23, row: 8 };
    expect(crossOver(w, data)).toEqual({ ok: false, reason: TOO_LADEN });
    w.position = { col: 5, row: 10 };
    expect(enterDungeon(w, data)).toEqual({ ok: false, reason: TOO_LADEN });
    expect(w.log).toHaveLength(lines);
  });

  it('stops travel after a quarter that leaves the party laden', () => {
    const w = stocked();
    const before = snapshot(w);
    w.laden = { dice: [6], components: [], owe: 1, shared: [] };
    expect(stopAfter(w, before, 'x')).toBe('The party is too laden to go on.');
  });

  it('refuses steps, stairs, camps, and the Ochre Sigil underground', () => {
    const w = stocked();
    w.position = { col: 5, row: 10 };
    expect(enterDungeon(w, data)).toEqual({ ok: true });
    nearlyFull(-1, w);
    w.laden = { dice: [4], components: [], owe: 1, shared: [] };
    expect(stairsHere(w, data)).toBeDefined();
    expect(step(w, data, 'forward')).toEqual({ ok: false, reason: TOO_LADEN });
    expect(takeStairs(w, data)).toEqual({ ok: false, reason: TOO_LADEN });
    expect(campUnderground(w, data, {})).toEqual({ ok: false, reason: TOO_LADEN });
    expect(sigilEscape(w, data, 'x')).toEqual({ ok: false, reason: TOO_LADEN });
  });

  it('keeps a Beastmaster from spending the quarter in the wilds', () => {
    const w = stocked();
    const m = ranger(w, [], 1);
    expect(bindable(w, data, m)).not.toEqual([]);
    nearlyFull(-1, w);
    w.laden = { dice: [4], components: [], owe: 1, shared: [] };
    expect(bindable(w, data, m)).toEqual([]);
  });
});

describe('a party wiped while too laden', () => {
  it('leaves no pickup waiting on the next party', () => {
    const w = laden();
    wipe(w, data);
    expect(w.laden).toBeNull();
  });
});

describe('saving a pickup too heavy to carry', () => {
  it('keeps it through a save, and older saves have none', () => {
    const w = laden();
    const back = parseWorld(serializeWorld(w), data);
    if (!back.ok) throw new Error(back.errors.join('; '));
    expect(back.world.laden).toEqual(w.laden);
    const up = WORLD_MIGRATIONS[60] as (raw: Record<string, unknown>) => Record<string, unknown>;
    expect(up({ schemaVersion: 60 })).toEqual({ schemaVersion: 61, laden: null });
  });
});
