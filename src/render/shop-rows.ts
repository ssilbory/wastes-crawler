// The town shop's rows: what is in stock, by kind; a member's pack to sell or hand on; and what the
// porters and beasts carry for the party (docs/rules-adaptation.md, Progression and economy). Pure.
import type { GameData } from '../game/character/context.ts';
import {
  entryEncumbrance,
  findItem,
  lineLabel,
  type CatalogItem,
  type InventoryEntry,
} from '../game/character/items.ts';
import { carriers } from '../game/world/loads.ts';
import { load } from '../game/world/mounts.ts';
import { shopStock } from '../game/world/shop-stock.ts';
import { sellPrice, shopPrice } from '../game/world/shop.ts';
import type { Member, World } from '../game/world/types.ts';
import { itemStats, itemText, lineStats } from './gear-view.ts';
import { rowKeys } from './row-keys.ts';
import { crowns, entryText, upkeepText } from './town-view.ts';
import type { WindowRow } from './window-rows.ts';

export type Kind = CatalogItem['kind'];

/** Each kind's heading, in the order the shop shows them. */
export const KINDS: Readonly<Record<Kind, string>> = {
  weapon: 'Weapons',
  armor: 'Armor',
  shield: 'Shields',
  gear: 'Gear',
  potion: 'Potions',
  scroll: 'Scrolls',
  device: 'Devices',
  bundle: 'Bundles',
};

export interface StockRow extends WindowRow {
  kind: Kind;
  price: number;
  /** Its fighting numbers and encumbrance. */
  text: string;
}

const listed = (...parts: (string | false | null)[]) => parts.filter(Boolean).join(' · ');
const weight = (n: number) => (n === 0 ? 'No encumbrance' : `Encumbrance ${n}`);

/** What the shop has in stock, kind by kind; its key is the item's id. */
export function stockRows(w: World, data: GameData): StockRow[] {
  const stock = shopStock(w, data);
  return (Object.keys(KINDS) as Kind[]).flatMap((kind) =>
    stock
      .filter((i) => i.kind === kind)
      .map((i) => {
        const stats = itemStats(data, i);
        const price = shopPrice(w, data, i.id);
        const one = { id: i.id, quantity: 1, location: 'stowed' as const };
        return {
          key: i.id,
          name: i.name,
          line: listed(i.name, crowns(price), stats),
          kind,
          price,
          text: listed(stats, weight(entryEncumbrance(data, i, one))),
        };
      }),
  );
}

export interface PackRow extends WindowRow {
  entry: InventoryEntry;
  /** Its place in the pack. */
  index: number;
  /** What one sells for. */
  each: number;
  text: string;
}

/** A key for each line, which stays as it is moved about the pack, sold down, or worn out. */
export const lineKeys = (pack: readonly InventoryEntry[]): string[] =>
  rowKeys(pack.map((e) => JSON.stringify({ ...e, quantity: 0, location: '', upkeep: 0 })));

/** What a line's name leaves out: how many, where, in what repair, and its numbers. */
const carried = (data: GameData, e: InventoryEntry): string => {
  const item = findItem(data, e.id);
  return listed(
    e.quantity > 1 && `${e.quantity} held`,
    e.location,
    upkeepText(data, e),
    lineStats(data, item, e.bonus ?? 0),
    item ? weight(entryEncumbrance(data, item, e)) : null,
    item ? itemText(item) : null,
  );
};

/** A member's pack, in its own order. */
export function packRows(w: World, data: GameData, m: Member): PackRow[] {
  const ids = lineKeys(m.character.inventory);
  return m.character.inventory.map((entry, index) => ({
    key: `${m.id} ${ids[index]}`,
    name: lineLabel(data, entry),
    line: entryText(data, entry),
    entry,
    index,
    each: sellPrice(w, data, entry),
    text: carried(data, entry),
  }));
}

export interface LoadRow extends WindowRow {
  /** Who carries it, and how much of what they can. */
  holder: { id: string; name: string; load: string };
  /** Null for someone with nothing to carry yet. */
  item: { entry: InventoryEntry; index: number; text: string } | null;
}

/** What the porters, pack beasts and mounts carry, holder by holder. */
export function loadRows(w: World, data: GameData): LoadRow[] {
  return carriers(w, data).flatMap(({ holder: p, capacity }): LoadRow[] => {
    const holder = { id: p.id, name: p.name, load: `${load(data, p)}/${capacity}` };
    const ids = lineKeys(p.inventory);
    if (ids.length === 0)
      return [
        {
          key: p.id,
          name: `${p.name}'s load`,
          line: `${p.name}: nothing yet`,
          holder,
          item: null,
        },
      ];
    return p.inventory.map((entry, index) => ({
      key: `${p.id} ${ids[index]}`,
      name: lineLabel(data, entry),
      line: `${p.name}: ${entryText(data, entry)}`,
      holder,
      item: { entry, index, text: carried(data, entry) },
    }));
  });
}
