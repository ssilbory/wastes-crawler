// vendor/cwn-srd/ 1.7.5 Choose Starting Gear: $500 of gear plus one item costing no more than
// $1,000. Restricted (@) gear needs a Contact to buy (3.3.0, 3.4.2), and there are no Contacts yet
// (docs/rules-adaptation.md, Chrome Wastes), so none of it can be bought at creation.
import type { CwnData, OperatorItem } from '../../data/schemas/cwn/index.ts';
import { fail, INCOMPLETE, OK, type GearChoice, type StepStatus } from './choices.ts';

export const STARTING_FUNDS = 500;
export const FREE_ITEM_LIMIT = 1000;

export type ItemKind = OperatorItem['kind'];

export interface ShopItem {
  kind: ItemKind;
  id: string;
  name: string;
  cost: number;
  restricted: boolean;
}

/** Every armor, weapon, mission gear, and cyberdeck record with a price. */
export function shopItems(data: CwnData): ShopItem[] {
  const out: ShopItem[] = [];
  for (const a of data.armor)
    out.push({ kind: 'armor', id: a.id, name: a.name, cost: a.cost, restricted: a.restricted });
  for (const w of data.weapons) {
    if (w.cost !== null)
      out.push({ kind: 'weapon', id: w.id, name: w.name, cost: w.cost, restricted: w.restricted });
  }
  for (const g of data.gear)
    out.push({ kind: 'gear', id: g.id, name: g.name, cost: g.cost, restricted: false });
  for (const d of data.cyberdecks)
    out.push({ kind: 'deck', id: d.id, name: d.name, cost: d.cost, restricted: false });
  return out;
}

export interface GearOutcome {
  status: StepStatus;
  inventory: OperatorItem[];
  /** Dollars left of the $500. */
  cash: number;
}

function addItem(inventory: OperatorItem[], kind: ItemKind, id: string, quantity: number): void {
  const have = inventory.find((i) => i.kind === kind && i.id === id);
  if (have) have.quantity += quantity;
  else inventory.push({ kind, id, quantity });
}

/**
 * The gear step. `drones` is what creation's drones take from it: dollars from the $500, and
 * whether one of them is the free item. `issued` is a ready-made starter's own weapon, in the free
 * item's place, which no choice made in the builder can ask for (docs/rules-adaptation.md, The rig).
 */
export function evaluateGear(
  data: CwnData,
  choice: GearChoice,
  drones: { cash: number; free: boolean } = { cash: 0, free: false },
  issued?: string,
): GearOutcome {
  const shop = shopItems(data);
  const find = (kind: ItemKind, id: string) => shop.find((s) => s.kind === kind && s.id === id);
  const inventory: OperatorItem[] = [];
  let spent = drones.cash;
  for (const b of choice.bought) {
    const item = find(b.kind, b.id);
    if (!item)
      return { status: fail(`unknown ${b.kind} ${b.id}`), inventory, cash: STARTING_FUNDS };
    if (!Number.isInteger(b.quantity) || b.quantity < 1) {
      return { status: fail(`${item.name}: buy a whole number`), inventory, cash: STARTING_FUNDS };
    }
    if (item.restricted) {
      return {
        status: fail(`${item.name} needs a Contact to buy`),
        inventory,
        cash: STARTING_FUNDS,
      };
    }
    spent += item.cost * b.quantity;
    addItem(inventory, b.kind, b.id, b.quantity);
  }
  if (spent > STARTING_FUNDS) {
    return {
      status: fail(`that costs $${spent}, more than $${STARTING_FUNDS}`),
      inventory,
      cash: 0,
    };
  }
  const cash = STARTING_FUNDS - spent;
  if (issued !== undefined) {
    const taken = drones.free || choice.freeItem !== null;
    if (taken)
      return { status: fail('an issued weapon takes the free item’s place'), inventory, cash };
    addItem(inventory, 'weapon', issued, 1);
    return { status: OK, inventory, cash };
  }
  if (drones.free) {
    const status = choice.freeItem ? fail('the one free item is already a drone') : OK;
    return { status, inventory, cash };
  }
  if (!choice.freeItem) return { status: INCOMPLETE, inventory, cash };
  const free = find(choice.freeItem.kind, choice.freeItem.id);
  if (!free)
    return {
      status: fail(`unknown ${choice.freeItem.kind} ${choice.freeItem.id}`),
      inventory,
      cash,
    };
  if (free.cost > FREE_ITEM_LIMIT) {
    return { status: fail(`the free item can cost at most $${FREE_ITEM_LIMIT}`), inventory, cash };
  }
  if (free.restricted)
    return { status: fail(`${free.name} needs a Contact to buy`), inventory, cash };
  addItem(inventory, free.kind, free.id, 1);
  return { status: OK, inventory, cash };
}

/** The armor worn by default: the one with the best Ranged AC, accessories aside. */
export function bestArmor(data: CwnData, inventory: readonly OperatorItem[]): string | null {
  const worn = data.armor
    .filter(
      (a) => a.kind !== 'accessory' && inventory.some((i) => i.kind === 'armor' && i.id === a.id),
    )
    .sort((a, b) => b.rangedAc - a.rangedAc)[0];
  return worn?.id ?? null;
}
