// A member's gear and load for the inventory panel (Phase 17): each line's encumbrance, the
// Readied and Stowed totals against their limits, who could take it, and what salvaging it would
// give (salvage.ts). Pure.
import type { ItemIcon, ItemLocation } from '../data/schemas/index.ts';
import type { GameData } from '../game/character/context.ts';
import { canBeWorn } from '../game/character/equipment.ts';
import {
  entryEncumbrance,
  findItem,
  lineLabel,
  type InventoryEntry,
} from '../game/character/items.ts';
import { loadAfterGift } from '../game/world/inventory.ts';
import { memberLoad, partyLoad } from '../game/world/party-load.ts';
import { salvager, salvageYield } from '../game/world/salvage.ts';
import type { World } from '../game/world/types.ts';
import type { Load } from '../rules/encumbrance.ts';
import { lineStats } from './gear-view.ts';
import { entryIcon, itemMark, shownOrder } from './item-view.ts';
import { loadText, overText, readiedBar, stowedBar, type LoadBar } from './load-view.ts';
import type { ItemMark } from './pixel/items/item-icon.ts';

export interface GearLine {
  index: number;
  name: string;
  icon: ItemIcon;
  mark: ItemMark;
  quantity: number;
  location: ItemLocation;
  /** Encumbrance of the whole line. */
  encumbrance: number;
  /** A weapon's, armor's, or shield's fighting numbers; null for other gear. */
  stats: string | null;
  /** Whether it is made to be worn, whoever it fits. */
  wearable: boolean;
  /** What one unit salvages into, "0.25 metal"; null if it can't be salvaged. */
  salvage: string | null;
}

/** One place gear is carried: its lines in the order shown, and its load where it has a limit. */
export interface GearPlace {
  location: ItemLocation;
  lines: GearLine[];
  bar: LoadBar | null;
}

export interface InventoryView {
  name: string;
  /** Their own gear and their share of the party stash. */
  load: Load;
  /** Their share of the party stash's weight (Party stash). */
  stash: number;
  /** Every line, in the pack's own order. */
  lines: GearLine[];
  places: GearPlace[];
  /** "Overloaded by 5 in all", when both limits are passed. */
  over: string | null;
  /** Why nothing can change now, if so. */
  blocked: string | null;
  /** Underground, each change takes an exploration turn. */
  costsTurn: boolean;
  /** Who would salvage here, or why no one can. */
  salvager: { name: string } | { why: string };
}

/** One line of a pack, whoever carries it. */
export function gearLine(data: GameData, e: InventoryEntry, index: number): GearLine {
  const item = findItem(data, e.id);
  return {
    index,
    name: lineLabel(data, e),
    icon: entryIcon(data, e),
    mark: itemMark(data, e),
    quantity: e.quantity,
    location: e.location,
    encumbrance: item ? entryEncumbrance(data, item, e) : 0,
    stats: lineStats(data, item, e.bonus ?? 0),
    wearable: item !== undefined && canBeWorn(item),
    salvage: salvageText(data, e),
  };
}

/** What a line says under its name: that it is magic, and a weapon's or armor's numbers. */
export const lineDetail = (line: GearLine): string =>
  [line.mark.magic && 'Magic', line.stats].filter(Boolean).join(' · ');

export function inventoryView(w: World, data: GameData, memberId: string): InventoryView | null {
  const m = w.members.find((x) => x.id === memberId);
  if (!m) return null;
  const c = m.character;
  const party = partyLoad(w, data);
  const load = memberLoad(w, data, m, party);
  const stash = party.shares[m.id] ?? 0;
  const lines = c.inventory.map((e, index) => gearLine(data, e, index));
  const at = (location: ItemLocation) =>
    shownOrder(data, c.inventory, location).map((i) => lines[i] as GearLine);
  const worn = at('worn');
  const wornLoad = worn.reduce((sum, l) => sum + l.encumbrance, 0);
  const readied = readiedBar(load, wornLoad);
  const stowed = stowedBar(load, stash);
  return {
    name: c.name,
    load,
    stash,
    lines,
    places: [
      { location: 'worn', lines: worn, bar: null },
      { location: 'readied', lines: at('readied'), bar: readied },
      { location: 'stowed', lines: at('stowed'), bar: stowed },
    ],
    over: readied.over && stowed.over ? `${overText(load)} in all` : null,
    blocked: w.encounter ? 'Settle the encounter first.' : null,
    costsTurn: w.dungeon !== null,
    salvager: ((s) => (typeof s === 'string' ? { why: s } : { name: s.character.name }))(
      salvager(w, data),
    ),
  };
}

function salvageText(data: GameData, e: InventoryEntry): string | null {
  const y = salvageYield(data, e);
  return y && `${y.amount} ${y.type}`;
}

export interface GiftChoice {
  id: string;
  name: string;
  /** Their load with the gift, "Readied 3/5, Stowed 8/10"; null when they can't take it. */
  load: string | null;
  /** "Overloaded by 2" with the gift, or why it would be refused. */
  warning: string | null;
  /** What to ask before a gift that would leave them unable to move, as the party stash can. */
  ask: string | null;
}

/** Each living member who could be handed so many of a line, and what it would do to them. */
export function giftChoices(
  w: World,
  data: GameData,
  fromId: string,
  index: number,
  quantity: number,
): GiftChoice[] {
  return w.members
    .filter((m) => m.id !== fromId && !m.dead)
    .map((m) => {
      const { id, character } = m;
      const after = loadAfterGift(w, data, fromId, index, id, quantity);
      return typeof after === 'string'
        ? { id, name: character.name, load: null, warning: after, ask: null }
        : {
            id,
            name: character.name,
            load: loadText({ ...after, state: 'ok' }),
            warning: overText(after),
            ask:
              after.state === 'too-heavy'
                ? `${character.name} will be too heavy to move. Give anyway?`
                : null,
          };
    });
}
