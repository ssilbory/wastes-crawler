import { describe, expect, it } from 'vitest';
import { hire } from '../../../src/game/world/hire.ts';
import { accrueShares } from '../../../src/game/world/npcs.ts';
import { goodwill } from '../../../src/game/world/parley.ts';
import {
  leaveDie,
  leaveNewSmallest,
  partyLoad,
  pickUp,
  stillLaden,
} from '../../../src/game/world/party-load.ts';
import { addLoot } from '../../../src/game/world/shop.ts';
import { wipe } from '../../../src/game/world/town.ts';
import type { LootDice } from '../../../src/data/schemas/index.ts';
import type { Npc, World } from '../../../src/game/world/types.ts';
import { data, encounter, world } from './helpers.ts';

/** The starters in Rubblegate with a guard, who takes a quarter share. */
function hired(): World {
  const w = world();
  w.purse = 100;
  hire(w, data, 'guard');
  return w;
}
const guard = (w: World) => w.npcs[0] as Npc;

/** What the guard is owed on `dice` paid at once. */
function owedOn(dice: LootDice[]): number {
  const w = hired();
  accrueShares(w, data, dice);
  return guard(w).owed;
}

/** Fills the stash with d4s until `left` more dice fit, whoever carries it. */
function nearlyFull(w: World, left: number): World {
  w.rations = 0;
  w.components = {};
  let n = 0;
  do w.loot = [{ count: ++n, sides: 4 }];
  while (partyLoad(w, data).overflow === 0);
  w.loot = [{ count: n - 1 - left, sides: 4 }];
  return w;
}

const d6s = (w: World) => () => addLoot(w, [{ count: 2, sides: 6 }]);

describe('hireling shares of a pickup too heavy to carry (Hirelings, Party stash)', () => {
  it('pays at once on a pickup that fits, and nothing on one that isn’t shared', () => {
    const w = hired();
    pickUp(w, data, d6s(w), true);
    expect(w.laden).toBeNull();
    expect(guard(w).owed).toBe(owedOn([{ count: 2, sides: 6 }]));
    const quest = hired();
    pickUp(quest, data, d6s(quest));
    expect(guard(quest).owed).toBe(0);
  });

  it('owes nothing on dice left behind', () => {
    const w = nearlyFull(hired(), 0);
    pickUp(w, data, d6s(w), true);
    expect(w.laden?.shared).toEqual([6, 6]);
    expect(guard(w).owed).toBe(0);
    leaveDie(w, data, 6);
    expect(w.laden).not.toBeNull();
    leaveDie(w, data, 6);
    expect(w.laden).toBeNull();
    expect(guard(w).owed).toBe(0);
  });

  it('owes a share on the dice kept once the party has chosen', () => {
    const w = nearlyFull(hired(), 1);
    pickUp(w, data, d6s(w), true);
    expect(guard(w).owed).toBe(0);
    leaveDie(w, data, 6);
    expect(w.laden).toBeNull();
    expect(guard(w).owed).toBe(owedOn([{ count: 1, sides: 6 }]));
  });

  it('owes a share on what leaving the smallest new dice keeps', () => {
    const w = nearlyFull(hired(), 1);
    const gain = () =>
      addLoot(w, [
        { count: 1, sides: 12 },
        { count: 2, sides: 6 },
      ]);
    pickUp(w, data, gain, true);
    expect(leaveNewSmallest(w, data)).toEqual({ ok: true });
    expect(w.loot.find((d) => d.sides === 6)).toBeUndefined();
    expect(guard(w).owed).toBe(owedOn([{ count: 1, sides: 12 }]));
  });

  it('owes on all of it once the load comes back some other way', () => {
    const w = nearlyFull(hired(), 0);
    pickUp(w, data, d6s(w), true);
    // An unshared pickup on top is kept but owes no share.
    pickUp(w, data, () => addLoot(w, [{ count: 1, sides: 8 }]));
    expect(w.laden?.dice).toEqual([6, 6, 8]);
    expect(w.laden?.shared).toEqual([6, 6]);
    w.loot = w.loot.filter((d) => d.sides !== 4);
    expect(stillLaden(w, data)).toBe(false);
    expect(guard(w).owed).toBe(owedOn([{ count: 2, sides: 6 }]));
  });

  it('defers a parley’s tribute until the party has chosen', () => {
    const w = nearlyFull(hired(), 0);
    w.encounter = encounter([['thug-or-militia']], { reaction: 'helpful', hostile: false });
    goodwill(w, data);
    expect(w.laden?.shared).toEqual([6]);
    expect(guard(w).owed).toBe(0);
    leaveDie(w, data, 4);
    expect(w.laden).toBeNull();
    expect(guard(w).owed).toBe(owedOn([{ count: 1, sides: 6 }]));
  });

  it('pays nothing when the party falls while too laden', () => {
    const w = nearlyFull(hired(), 0);
    pickUp(w, data, d6s(w), true);
    wipe(w, data);
    expect(w.laden).toBeNull();
    expect(guard(w).owed).toBe(0);
  });
});
