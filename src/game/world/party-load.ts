// The party stash's weight (docs/rules-adaptation.md, Inventory in Phase 17: Party stash): loot
// dice and components carried in common fill spare Stowed room, porters, other hirelings, pack
// beasts, and mounts first, then the PCs with the most room, then their Overloaded margins (the
// Encumbrance and Overloaded house rules, after vendor/wwn-srd/2.0 The Rules of the Game/2.9.0
// Encumbrance.md).
import type { LootDice } from '../../data/schemas/index.ts';
import { carryLoad, type Load } from '../../rules/encumbrance.ts';
import type { GameData } from '../character/context.ts';
import { componentName } from './components.ts';
import { load } from './mounts.ts';
import { stashCarriers } from './loads.ts';
import { alive, memberSheet, note } from './members.ts';
import { accrueShares } from './npcs.ts';
import type { TownResult } from './services.ts';
import type { Member, World } from './types.ts';

export interface PartyLoad {
  /** The stash's weight in Stowed items. */
  weight: number;
  /** Who carries how much of it, by member, NPC, or mount id. */
  shares: Record<string, number>;
  /** Weight past every PC's Overloaded margin, also counted in a PC's share. */
  overflow: number;
}

const count = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0);

/** The stash's weight: loot dice, components, and the rations die at their content weights. */
export function stashWeight(w: World, data: GameData): number {
  const { lootDie, component, rations } = data.content.equipmentRules.stash;
  const dice = w.loot.reduce((sum, d) => sum + d.count, 0);
  const food = w.rations === 0 ? 0 : rations[`${w.rations}`];
  return dice * lootDie + count(w.components) * component + food;
}

/** A member's own load, from their gear alone. */
const ownLoad = (data: GameData, m: Member) => memberSheet(data, m).equipment.load;

/** Spreads the stash's weight over the party, in the order the house rule gives. */
export function partyLoad(w: World, data: GameData): PartyLoad {
  const weight = stashWeight(w, data);
  const shares: Record<string, number> = {};
  let left = weight;
  const give = (id: string, room: number) => {
    const share = Math.min(left, Math.max(0, room));
    if (share <= 0) return;
    shares[id] = (shares[id] ?? 0) + share;
    left -= share;
  };
  for (const c of stashCarriers(w, data)) give(c.holder.id, c.capacity - load(data, c.holder));
  const pcs = alive(w).map((m) => ({ m, l: ownLoad(data, m) }));
  const byRoom = [...pcs].sort(
    (a, b) => b.l.stowedLimit - b.l.stowed - (a.l.stowedLimit - a.l.stowed),
  );
  for (const { m, l } of byRoom) give(m.id, l.stowedLimit - l.stowed);
  // The Overloaded margin is half Strength, less what the PC's own gear already takes of it.
  const margin = ({ m, l }: (typeof pcs)[number]) =>
    Math.floor(memberSheet(data, m).scores.str / 2) - l.excess;
  const byMargin = [...pcs].sort((a, b) => margin(b) - margin(a));
  for (const pc of byMargin) give(pc.m.id, margin(pc));
  const overflow = left;
  const strongest = byMargin[0];
  if (overflow > 0 && strongest) shares[strongest.m.id] = (shares[strongest.m.id] ?? 0) + overflow;
  return { weight, shares, overflow };
}

/** A member's load with their share of the stash. */
export function memberLoad(w: World, data: GameData, m: Member, party = partyLoad(w, data)): Load {
  const l = ownLoad(data, m);
  const str = memberSheet(data, m).scores.str;
  return carryLoad(l.readied, l.stowed + (party.shares[m.id] ?? 0), str, l.stowedLimit - str);
}

type Stash = { loot: LootDice[]; components: Record<string, number> };
const snapshot = (w: World): Stash => ({
  loot: w.loot.map((d) => ({ ...d })),
  components: { ...w.components },
});

/** Loot dice and component ids gained since `before`. */
function gained(w: World, before: Stash): { dice: number[]; components: string[] } {
  const was = (sides: number) => before.loot.find((d) => d.sides === sides)?.count ?? 0;
  const dice = w.loot.flatMap((d) =>
    Array<number>(Math.max(0, d.count - was(d.sides))).fill(d.sides),
  );
  const components = Object.entries(w.components).flatMap(([id, n]) =>
    Array<string>(Math.max(0, n - (before.components[id] ?? 0))).fill(id),
  );
  return { dice: dice.sort((a, b) => a - b), components };
}

function dropDie(w: World, sides: number): void {
  w.loot = w.loot
    .map((d) => (d.sides === sides ? { ...d, count: d.count - 1 } : d))
    .filter((d) => d.count > 0);
}

function dropComponent(w: World, id: string): void {
  const n = (w.components[id] as number) - 1;
  w.components = Object.fromEntries(
    Object.entries({ ...w.components, [id]: n }).filter(([, v]) => v > 0),
  );
}

/** The stash weight of the loot dice and components gained. */
function weightOf(data: GameData, got: { dice: number[]; components: string[] }): number {
  const { lootDie, component } = data.content.equipmentRules.stash;
  return got.dice.length * lootDie + got.components.length * component;
}

/** Loot dice by size, from a list of sides. */
function asDice(sides: readonly number[]): LootDice[] {
  const n = new Map<number, number>();
  for (const s of sides) n.set(s, (n.get(s) ?? 0) + 1);
  return [...n].map(([s, count]) => ({ count, sides: s }));
}

/**
 * Runs `gain` and keeps it all; the weight it puts the party over by waits on a choice. With
 * `shared`, hirelings take their shares of its dice now, or of those kept once the party has chosen.
 */
export function pickUp(w: World, data: GameData, gain: () => void, shared = false): void {
  const before = snapshot(w);
  stillLaden(w, data);
  const was = partyLoad(w, data).overflow;
  gain();
  const got = gained(w, before);
  const over = Math.min(partyLoad(w, data).overflow - was, weightOf(data, got));
  if (over <= 0) {
    if (shared) accrueShares(w, data, asDice(got.dice));
    return;
  }
  if (!w.laden) note(w, 'Too laden to carry it all, the party must choose what to leave behind.');
  w.laden = {
    dice: [...(w.laden?.dice ?? []), ...got.dice].sort((a, b) => a - b),
    components: [...(w.laden?.components ?? []), ...got.components],
    owe: (w.laden?.owe ?? 0) + over,
    shared: [...(w.laden?.shared ?? []), ...(shared ? got.dice : [])].sort((a, b) => a - b),
  };
}

/** Ends the choice: hirelings take their shares of the shared dice still kept. */
function settle(w: World, data: GameData): void {
  const { dice, shared } = w.laden as Laden;
  w.laden = null;
  const kept = [...dice];
  const paid = shared.filter((s) => {
    const i = kept.indexOf(s);
    if (i >= 0) kept.splice(i, 1);
    return i >= 0;
  });
  accrueShares(w, data, asDice(paid));
}

/** How much weight the party must still leave for the pickups it must choose about, or 0. */
export function ladenBy(w: World, data: GameData): number {
  return w.laden ? Math.min(w.laden.owe, partyLoad(w, data).overflow) : 0;
}

/** Whether a pickup still waits on the party to choose; clears it once the load is back. */
export function stillLaden(w: World, data: GameData): boolean {
  if (w.laden && ladenBy(w, data) <= 0) settle(w, data);
  return w.laden !== null;
}

export const TOO_LADEN = 'The party is too laden to move on. Choose what to leave behind first.';

/** Why the party can't move on, travel, or camp: a pickup it must choose about. */
export function ladenReason(w: World, data: GameData): string | null {
  return ladenBy(w, data) > 0 ? TOO_LADEN : null;
}

/** Leaves the pickups' smallest dice, then their components, until nothing more is owed. */
export function leaveNewSmallest(w: World, data: GameData): TownResult {
  const laden = w.laden;
  if (!laden) return { ok: false, reason: 'The party carries all it picked up.' };
  const { lootDie, component } = data.content.equipmentRules.stash;
  let excess = ladenBy(w, data);
  const left: string[] = [];
  const kept = [...laden.dice];
  for (const sides of laden.dice) {
    if (excess <= 0) break;
    // Dice of a size are alike, so any of them will do; one left by hand is already gone.
    if (!w.loot.some((d) => d.sides === sides)) continue;
    dropDie(w, sides);
    kept.splice(kept.indexOf(sides), 1);
    left.push(`a d${sides}`);
    excess -= lootDie;
  }
  for (const id of laden.components) {
    if (excess <= 0) break;
    if (!w.components[id]) continue;
    dropComponent(w, id);
    left.push(componentName(data, id).toLowerCase());
    excess -= component;
  }
  laden.dice = kept;
  settle(w, data);
  if (left.length > 0)
    note(w, `Too laden to carry it all, the party leaves behind ${left.join(', ')}.`);
  return { ok: true };
}

/** Whether one more of a component fits without leaving anything behind. */
export function roomFor(w: World, data: GameData, id: string): boolean {
  const before = partyLoad(w, data).overflow;
  const was = w.components;
  w.components = { ...was, [id]: (was[id] ?? 0) + 1 };
  const after = partyLoad(w, data).overflow;
  w.components = was;
  return after <= before;
}

type Laden = NonNullable<World['laden']>;

/** The list without its first `x`. */
function without<T>(xs: T[], x: T): T[] {
  const i = xs.indexOf(x);
  return i < 0 ? xs : [...xs.slice(0, i), ...xs.slice(i + 1)];
}

/** Counts what a too-laden party chose to leave against its pickups, and notes it. */
function chose(w: World, data: GameData, weight: number, what: string): void {
  (w.laden as Laden).owe -= weight;
  note(w, `Too laden to carry it all, the party leaves behind ${what}.`);
  stillLaden(w, data);
}

/** Leaves one loot die of a size behind for good. */
export function leaveDie(w: World, data: GameData, sides: number): TownResult {
  if (!w.loot.some((d) => d.sides === sides))
    return { ok: false, reason: `No d${sides} to leave.` };
  const choosing = stillLaden(w, data);
  dropDie(w, sides);
  if (choosing) {
    const laden = w.laden as Laden;
    laden.dice = without(laden.dice, sides);
    chose(w, data, data.content.equipmentRules.stash.lootDie, `a d${sides}`);
  }
  return { ok: true };
}

/** Leaves one component behind for good. */
export function leaveComponent(w: World, data: GameData, id: string): TownResult {
  const name = componentName(data, id).toLowerCase();
  if (!w.components[id]) return { ok: false, reason: `No ${name} to leave.` };
  const choosing = stillLaden(w, data);
  dropComponent(w, id);
  if (choosing) {
    const laden = w.laden as Laden;
    laden.components = without(laden.components, id);
    chose(w, data, data.content.equipmentRules.stash.component, name);
  }
  return { ok: true };
}
