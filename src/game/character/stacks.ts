// Inventory lines: joining like with like, and splitting part of a stack off (Phase 17).
import type { ItemLocation } from '../../data/schemas/index.ts';
import type { InventoryEntry } from './items.ts';

/** Two lines of the same thing, alike in everything but how many and where they are. */
function sameKind(a: InventoryEntry, b: InventoryEntry): boolean {
  const kind = (e: InventoryEntry) =>
    JSON.stringify([
      e.id,
      e.small === true,
      e.barding === true,
      e.quality ?? null,
      e.serial ?? null,
      e.maker ?? null,
      e.bonus ?? 0,
      e.upkeep ?? 0,
      e.spell ?? null,
      e.casterLevel ?? 0,
      e.spells ?? [],
      e.charges ?? 0,
      e.ability ?? null,
      e.flaws ?? [],
      e.die ?? 12,
      (e.mods ?? []).map((m) => [m.id, [...m.components].sort(), m.free === true]),
    ]);
  return kind(a) === kind(b);
}

/** The index of the line an entry would join, or -1. */
export const lineLike = (inventory: readonly InventoryEntry[], entry: InventoryEntry): number =>
  inventory.findIndex((e) => e.location === entry.location && sameKind(e, entry));

/**
 * Where a line went once some or all of it was moved or taken away and a turn may have burned a
 * torch, which shifts the rest: the line itself, or in `moved` its new place, or else the nearest
 * that is left in the `order` shown, later ones first. Null when none is.
 */
export function lineAfter(
  before: readonly InventoryEntry[],
  after: readonly InventoryEntry[],
  order: readonly number[],
  index: number,
  went: { all: boolean; moved?: ItemLocation | undefined },
): { index: number; same: boolean } | null {
  const now = (at: number, location?: ItemLocation) => {
    const entry = before[at] as InventoryEntry;
    const there = after[at];
    // Of two lines alike, the one still in its place.
    if (!location && there && lineLike([there], entry) === 0) return at;
    return lineLike(after, location ? { ...entry, location } : entry);
  };
  const same = went.all ? (went.moved ? now(index, went.moved) : -1) : now(index);
  if (same >= 0) return { index: same, same: true };
  const at = order.indexOf(index);
  for (const near of [...order.slice(at + 1), ...order.slice(0, at).reverse()]) {
    const found = now(near);
    if (found >= 0) return { index: found, same: false };
  }
  return null;
}

/** Puts a line into an inventory, joining a matching line in the same place. */
export function putLine(inventory: InventoryEntry[], entry: InventoryEntry): InventoryEntry[] {
  const same = lineLike(inventory, entry);
  if (same < 0) return [...inventory, entry];
  return inventory.map((e, i) =>
    i === same ? { ...e, quantity: e.quantity + entry.quantity } : e,
  );
}

/** Takes `quantity` of a line, splitting the stack when it's only part of it. */
export function takeLine(
  inventory: InventoryEntry[],
  index: number,
  quantity: number,
): { taken: InventoryEntry; rest: InventoryEntry[] } {
  const entry = inventory[index] as InventoryEntry;
  const rest =
    quantity < entry.quantity
      ? inventory.map((e, i) => (i === index ? { ...e, quantity: e.quantity - quantity } : e))
      : inventory.filter((_, i) => i !== index);
  return { taken: { ...entry, quantity }, rest };
}
