// What the town's craftsman, alchemist and wizard have to sell, make to order, and hand over when
// it is done, a row each (docs/rules-adaptation.md, Crafting and modifying gear: Craftsmen; Potions;
// Potions, scrolls, and magic devices: Wizards). Pure.
import type { Alchemist, Craftsman, Wizard, WizardPiece } from '../data/schemas/index.ts';
import type { GameData } from '../game/character/context.ts';
import { findItem, type CatalogItem } from '../game/character/items.ts';
import { alchemistState, brewsToOrder, stockListed } from '../game/world/alchemists.ts';
import { brewItem, reagentsListed } from '../game/world/brewing.ts';
import { componentName } from '../game/world/components.ts';
import {
  componentPrice,
  craftsmanState,
  goodsPiece,
  magicStockPrice,
} from '../game/world/craftsmen.ts';
import { goodsPrice } from '../game/world/smith-mods.ts';
import { pieceName, type Piece } from '../game/world/smith-work.ts';
import { priceHere } from '../game/world/town-prices.ts';
import type { World } from '../game/world/types.ts';
import { wizardPieceName, wizardStockPrice } from '../game/world/wizard-wares.ts';
import { wizardState } from '../game/world/wizards.ts';
import { daysText } from '../game/world/wording.ts';
import { brewText } from './brew-view.ts';
import { itemStats, itemText } from './gear-view.ts';
import { rowKeys } from './row-keys.ts';
import { crowns } from './town-view.ts';
import type { WindowRow } from './window-rows.ts';

/** Something ready-made, at its place in the month's stock. */
export interface WareRow extends WindowRow {
  index: number;
  price: number;
  text: string | null;
}

export interface SmithRow extends WareRow {
  piece: Piece;
}

/** Something ordered, at its place among all the party's orders. */
export interface OrderRow<T> extends WindowRow {
  index: number;
  ready: boolean;
  order: T;
}

const keyed = <T extends WindowRow>(rows: T[]): T[] => {
  const keys = rowKeys(rows.map((r) => r.key));
  return rows.map((r, i) => ({ ...r, key: keys[i] as string }));
};

function smithRow(data: GameData, piece: Piece, price: number, index: number): SmithRow {
  const item = findItem(data, piece.weapon) as CatalogItem;
  const sized = item.kind === 'armor' ? ' (sized to fit)' : '';
  const name = `${pieceName(data, piece)}${sized}`;
  return {
    key: name,
    name,
    line: `${name} · ${crowns(price)}`,
    index,
    price,
    text: itemStats(data, item, piece.bonus ?? 0),
    piece,
  };
}

/** The magic weapons and armor a craftsman has ready. */
export const smithMagic = (w: World, data: GameData, c: Craftsman): SmithRow[] =>
  keyed(
    (craftsmanState(w, data, c)?.stock ?? []).map((s, i) =>
      smithRow(data, s, magicStockPrice(data, s.weapon, s.bonus), i),
    ),
  );

/** The plain, mastercrafted and modded work a craftsman has ready. */
export const smithGoods = (w: World, data: GameData, c: Craftsman): SmithRow[] =>
  keyed(
    (craftsmanState(w, data, c)?.goods ?? []).map((g, i) =>
      smithRow(data, goodsPiece(g), goodsPrice(data, goodsPiece(g)), i),
    ),
  );

export interface PartRow extends WindowRow {
  carried: number;
  stock: number;
  /** What the craftsman pays for one, and asks for one. */
  pays: number;
  asks: number;
}

/** Every component, with how many the party and the craftsman have; its key is its id. */
export function partRows(w: World, data: GameData, c: Craftsman): PartRow[] {
  const parts = craftsmanState(w, data, c)?.parts ?? {};
  return data.content.components.map(({ id, type }) => {
    const name = componentName(data, id);
    const [carried, stock] = [w.components[id] ?? 0, parts[id] ?? 0];
    const pays = componentPrice(data, id);
    return {
      key: id,
      name,
      line: `${name} (${type}): carried ${carried}, in stock ${stock}`,
      carried,
      stock,
      pays,
      asks: pays * data.content.craftingRules.craftsmen.sellMarkup,
    };
  });
}

export interface PotionRow extends WindowRow {
  price: number;
  text: string | null;
}

/** The doses an alchemist has ready; its key is the potion's id. */
export const potionStock = (w: World, data: GameData, a: Alchemist): PotionRow[] =>
  Object.entries(alchemistState(w, data, a)?.stock ?? {}).map(([id, n]) => {
    const item = brewItem(data, id);
    const price = priceHere(w, data, stockListed(data, id));
    return {
      key: id,
      name: item.name,
      line: `${item.name} (${n} left) · ${crowns(price)}`,
      price,
      text: brewText(data, id),
    };
  });

/** What an alchemist brews to order, at the price of so many doses; its key is the potion's id. */
export const brewOffers = (w: World, data: GameData, a: Alchemist, doses: number): PotionRow[] =>
  brewsToOrder(w, data, a).map((id) => {
    const item = brewItem(data, id);
    const at = (n: number) => priceHere(w, data, reagentsListed(data, id) * n);
    return {
      key: id,
      name: item.name,
      line: `${item.name} · ${crowns(at(1))} a dose`,
      price: at(doses),
      text: brewText(data, id),
    };
  });

/** What a wizard has ready. */
export const wizardStock = (
  w: World,
  data: GameData,
  wz: Wizard,
): (WareRow & { piece: WizardPiece })[] =>
  keyed(
    (wizardState(w, data, wz)?.stock ?? []).map((piece, index) => {
      const name = wizardPieceName(data, piece);
      const price = priceHere(w, data, wizardStockPrice(data, piece));
      return {
        key: name,
        name,
        line: `${name} · ${crowns(price)}`,
        index,
        price,
        text: itemText(findItem(data, piece.item) as CatalogItem),
        piece,
      };
    }),
  );

/** The orders that `mine` picks out, named and dated. */
function orderRows<T extends { readyDay: number }>(
  w: World,
  orders: readonly T[],
  mine: (o: T) => boolean,
  nameOf: (o: T) => string,
): OrderRow<T>[] {
  return keyed(
    orders.flatMap((order, index) => {
      if (!mine(order)) return [];
      const [name, left] = [nameOf(order), order.readyDay - w.day];
      const when = left > 0 ? `ready in ${daysText(left)}` : 'ready';
      return [{ key: name, name, line: `${name}: ${when}`, index, ready: left <= 0, order }];
    }),
  );
}

export const commissionRows = (w: World, data: GameData, c: Craftsman) =>
  orderRows(
    w,
    w.commissions,
    (j) => j.craftsman === c.id,
    (j) => pieceName(data, j),
  );

export const brewOrderRows = (w: World, data: GameData, a: Alchemist) =>
  orderRows(
    w,
    w.brewOrders,
    (o) => o.alchemist === a.id,
    (o) => `${o.doses} × ${brewItem(data, o.item).name}`,
  );

export const wizardOrderRows = (w: World, data: GameData, wz: Wizard) =>
  orderRows(
    w,
    w.wizardOrders,
    (o) => o.wizard === wz.id,
    (o) => wizardPieceName(data, o),
  );
