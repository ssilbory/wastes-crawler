// The town shop and loot exchange (docs/rules-adaptation.md, Progression and economy): SRD prices
// (vendor/wwn-srd/3.0 Equipment, Armor, and Weapons/) with the spending-threshold surcharge, gear
// sold back for a fixed fraction, and loot dice rolled into crowns against the loot threshold.
import type { ItemLocation, LootDice, People } from '../../data/schemas/index.ts';
import { roll } from '../../rules/dice.ts';
import { lootPayout, toTenths } from '../../rules/economy.ts';
import type { GameData } from '../character/context.ts';
import { characterSheet } from '../character/derived.ts';
import { inventoryErrors } from '../character/equipment.ts';
import { putLine } from '../character/stacks.ts';
import { fitSize, sizedLine, type Size } from '../character/gear.ts';
import { entryPrice, findItem, type InventoryEntry } from '../character/items.ts';
import { findPeople } from '../character/people.ts';
import { note } from './members.ts';
import { afterSale, shopStock } from './shop-stock.ts';
import type { TownResult } from './services.ts';
import { tradePercent } from './trade.ts';
import { spoils } from './warlords.ts';
import type { Member, World } from './types.ts';
import {
  currentLedger,
  ledger,
  priceHere,
  spend,
  spendingThreshold,
  townHere,
} from './town-prices.ts';

const no = (reason: string): TownResult => ({ ok: false, reason });

function member(w: World, id: string): Member {
  const m = w.members.find((x) => x.id === id && !x.dead);
  if (!m) throw new Error(`no living party member ${id}`);
  return m;
}

/** Saved characters are checked against the content when loaded, so their people exists. */
const peopleOf = (data: GameData, m: Member) => findPeople(data, m.character.people) as People;

/** One unit's listed price in crowns. */
export function listedPrice(data: GameData, itemId: string): number {
  const item = findItem(data, itemId);
  if (!item?.cost) throw new Error(`${itemId} isn't for sale`);
  return entryPrice(data, item, { id: itemId, quantity: 1, location: 'stowed' }) / 10;
}

/** What one unit costs in this town today. */
export const shopPrice = (w: World, data: GameData, itemId: string) =>
  priceHere(w, data, listedPrice(data, itemId));

/**
 * Checks a changed inventory: worn and readied limits, sizing, and not too heavy to move. With
 * `before`, a change that leaves the member too heavy is still allowed when it lightens the load.
 */
export function inventoryProblem(
  data: GameData,
  m: Member,
  inventory: InventoryEntry[],
  before?: InventoryEntry[],
): string | null {
  const c = m.character;
  const errors = inventoryErrors(data, inventory, peopleOf(data, m));
  if (errors.length > 0) return errors.join('; ');
  const loadOf = (inv: InventoryEntry[]) =>
    characterSheet({ ...c, inventory: inv }, data).equipment.load;
  const after = loadOf(inventory);
  if (after.state !== 'too-heavy') return null;
  if (before && after.excess < loadOf(before).excess) return null;
  return `${c.name} can't carry that much`;
}

/** The size a member's own armor comes in; a purchase can ask for the other (Small armor). */
export const fitSizeOf = (data: GameData, m: Member): Size => fitSize(peopleOf(data, m));

/**
 * Sells `quantity` units into a member's pack, one at a time, if the shop has them
 * (shop-stock.ts); a purchase cut short by the price, the load, or a sell-out keeps what was bought
 * and says why. Armor comes in either size at the standard price; `size` defaults to the member's
 * own. A stowed suit of either size is carried by anyone.
 */
export function buy(
  w: World,
  data: GameData,
  memberId: string,
  itemId: string,
  size?: Size,
  quantity = 1,
): TownResult {
  return repeat(w, quantity, () => buyOne(w, data, memberId, itemId, size));
}

/** Does `once` up to `quantity` times, stopping at the first refusal. */
function repeat(w: World, quantity: number, once: () => TownResult): TownResult {
  if (!Number.isInteger(quantity) || quantity < 1) return no('Choose how many.');
  for (let done = 0; done < quantity; done++) {
    const r = once();
    if (r.ok) continue;
    if (done === 0) return r;
    const cut = `Only ${done} of ${quantity}: ${r.reason}`;
    note(w, cut);
    return { ok: true, note: cut };
  }
  return { ok: true };
}

function buyOne(
  w: World,
  data: GameData,
  memberId: string,
  itemId: string,
  size: Size | undefined,
): TownResult {
  const m = member(w, memberId);
  const name = findItem(data, itemId)?.name ?? itemId;
  const town = townHere(w, data);
  if (!shopStock(w, data).some((i) => i.id === itemId))
    return no(`${town.name} has no ${name} for sale.`);
  if (size === 'small' && findItem(data, itemId)?.kind !== 'armor')
    return no(`${name} isn't sold small.`);
  const line = { id: itemId, quantity: 1, location: 'stowed' as const };
  const entry = sizedLine(data, line, size ?? fitSizeOf(data, m));
  const inventory = putLine(m.character.inventory, entry);
  const problem = inventoryProblem(data, m, inventory);
  if (problem) return no(problem);
  const price = shopPrice(w, data, itemId);
  if (!spend(w, data, listedPrice(data, itemId))) return no(`That costs ${price} crowns.`);
  m.character = { ...m.character, inventory };
  if (afterSale(w, data, itemId)) note(w, `That was ${town.name}'s last ${name} for now.`);
  return { ok: true };
}

/** What one unit of an inventory line sells for, after the party haggles. */
export function sellPrice(w: World, data: GameData, entry: InventoryEntry): number {
  const item = findItem(data, entry.id);
  if (!item?.cost) return 0;
  const one = entryPrice(data, item, { ...entry, quantity: 1 }) / 10;
  return toTenths(
    (one * data.content.townRules.sellFraction * (100 + tradePercent(w, data) + spoils(w, data))) /
      100,
  );
}

/** Sells `quantity` units of an inventory line, one at a time. */
export function sell(
  w: World,
  data: GameData,
  memberId: string,
  index: number,
  quantity = 1,
): TownResult {
  // Never past the line's own stack, onto the line after it.
  const held = member(w, memberId).character.inventory[index]?.quantity ?? 1;
  if (quantity > held) return no(`Choose from 1 to ${held}.`);
  return repeat(w, quantity, () => sellOne(w, data, memberId, index));
}

function sellOne(w: World, data: GameData, memberId: string, index: number): TownResult {
  townHere(w, data);
  const m = member(w, memberId);
  const entry = m.character.inventory[index];
  if (!entry) throw new Error(`no inventory line ${index}`);
  const price = sellPrice(w, data, entry);
  if (price === 0) return no('No one here will buy that.');
  const inventory =
    entry.quantity > 1
      ? m.character.inventory.map((e, i) => (i === index ? { ...e, quantity: e.quantity - 1 } : e))
      : m.character.inventory.filter((_, i) => i !== index);
  m.character = { ...m.character, inventory };
  w.purse = toTenths(w.purse + price);
  return { ok: true };
}

/** Moves an inventory line between worn, readied, and stowed. */
export function setLocation(
  w: World,
  data: GameData,
  memberId: string,
  index: number,
  location: ItemLocation,
): TownResult {
  const m = member(w, memberId);
  const inventory = m.character.inventory.map((e, i) => (i === index ? { ...e, location } : e));
  const problem = inventoryProblem(data, m, inventory);
  if (problem) return no(problem);
  m.character = { ...m.character, inventory };
  return { ok: true };
}

/** Hands one unit of an inventory line to another living party member. */
export function giveItem(
  w: World,
  data: GameData,
  fromId: string,
  index: number,
  toId: string,
): TownResult {
  const from = member(w, fromId);
  const to = member(w, toId);
  const entry = from.character.inventory[index];
  if (!entry) throw new Error(`no inventory line ${index}`);
  const received = putLine(to.character.inventory, { ...entry, quantity: 1, location: 'stowed' });
  const problem = inventoryProblem(data, to, received);
  if (problem) return no(problem);
  from.character = {
    ...from.character,
    inventory:
      entry.quantity > 1
        ? from.character.inventory.map((e, i) =>
            i === index ? { ...e, quantity: e.quantity - 1 } : e,
          )
        : from.character.inventory.filter((_, i) => i !== index),
  };
  to.character = { ...to.character, inventory: received };
  return { ok: true };
}

/** Adds loot dice, keeping one entry per die size. */
export function addLoot(w: World, dice: readonly LootDice[]): void {
  for (const d of dice) {
    const same = w.loot.find((l) => l.sides === d.sides);
    if (same) same.count += d.count;
    else w.loot.push({ ...d });
  }
  w.loot.sort((a, b) => a.sides - b.sides);
}

/**
 * Rolls the loot dice sold, all carried unless the party picks fewer of each size (Sam's call), and
 * pays out against the town's loot threshold.
 */
export function exchangeLoot(
  w: World,
  data: GameData,
  selling: readonly LootDice[] = w.loot,
): { rolled: number; paid: number } {
  const town = townHere(w, data);
  const held = (sides: number) => w.loot.find((d) => d.sides === sides)?.count ?? 0;
  // One entry per die size, so a size listed twice can't sell more dice than are carried.
  const asked = new Map<number, number>();
  for (const d of selling) asked.set(d.sides, (asked.get(d.sides) ?? 0) + d.count);
  const sold = [...asked]
    // Only whole dice are sold, never more than are carried.
    .map(([sides, count]) => ({ sides, count: Math.min(Math.floor(count), held(sides)) }))
    .filter((d) => d.count > 0);
  if (sold.length === 0) return { rolled: 0, paid: 0 };
  const rules = data.content.townRules;
  const rolled = sold.reduce(
    (sum, d) => sum + roll(w.rng, { count: d.count, sides: d.sides, modifier: 0 }).total,
    0,
  );
  const threshold = spendingThreshold(data, town) * rules.lootThresholdFraction;
  const owed = lootPayout(
    currentLedger(w, data, town).looted,
    rolled,
    threshold,
    rules.lootDropRate,
  );
  ledger(w, data, town).looted += rolled;
  // A fallen Wastes warlord's villages pay more for it (warlords.ts).
  const paid = toTenths((owed * (100 + spoils(w, data))) / 100);
  w.purse = toTenths(w.purse + paid);
  const left = (d: LootDice) => d.count - (sold.find((s) => s.sides === d.sides)?.count ?? 0);
  w.loot = w.loot.map((d) => ({ ...d, count: left(d) })).filter((d) => d.count > 0);
  note(w, `The loot is worth ${rolled} crowns; ${town.name}'s traders pay ${paid}.`);
  return { rolled, paid };
}
