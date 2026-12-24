// Which icon an item takes, the marks on it, and how a pack's lines are grouped for show
// (docs/presentation-plan.md, F7b). Pure.
import type { ComponentType, ItemIcon, ItemLocation } from '../data/schemas/index.ts';
import type { GameData } from '../game/character/context.ts';
import { findItem, type InventoryEntry } from '../game/character/items.ts';
import type { ItemMark } from './pixel/items/item-icon.ts';

const COMPONENTS: Record<ComponentType, ItemIcon> = {
  hide: 'hide',
  wood: 'timber',
  metal: 'ingot',
  gem: 'gem',
  essence: 'essence',
};
const DEVICES = { wand: 'wand', staff: 'spellstaff', rod: 'rod' } as const;

/** Gear that is used up, or that feeds what is: shown together, after the weapons and magic. */
const SUPPLIES: ReadonlySet<ItemIcon> = new Set<ItemIcon>([
  'arrows',
  'bolts',
  'rations',
  'waterskin',
  'firewood',
  'tinder',
  'torch',
  'lantern',
  'oil',
  'candle',
  'antidote',
  'pouch',
  'spikes',
  'paper',
]);

/** The icon of a kind of item; a sack for one this version doesn't know. */
export function itemIcon(data: GameData, id: string): ItemIcon {
  const { icons, held, garb } = data.content.equipmentRules;
  const item = findItem(data, id);
  if (item?.kind === 'potion' || item?.kind === 'scroll') return item.kind;
  if (item?.kind === 'device') return DEVICES[item.device.device.kind];
  return icons[id] ?? held[id] ?? garb[id] ?? 'sack';
}

export const componentIcon = (type: ComponentType): ItemIcon => COMPONENTS[type];

/** A line's icon: barding has its own, whatever suit it matches. */
export const entryIcon = (data: GameData, e: InventoryEntry): ItemIcon =>
  e.barding ? 'barding' : itemIcon(data, e.id);

/** A line's quality tier, and whether it is magic: enchanted, or a potion, scroll or device. */
export function itemMark(data: GameData, e: InventoryEntry): ItemMark {
  const kind = findItem(data, e.id)?.kind;
  const magic = kind === 'potion' || kind === 'scroll' || kind === 'device';
  return { quality: e.quality ?? null, magic: magic || Boolean(e.bonus) || Boolean(e.ability) };
}

/** Weapons, then magic and scrolls, then supplies, then the rest. */
function group(data: GameData, e: InventoryEntry): number {
  const kind = findItem(data, e.id)?.kind;
  if (kind === 'weapon') return 0;
  if (itemMark(data, e).magic) return 1;
  return SUPPLIES.has(entryIcon(data, e)) ? 2 : 3;
}

/** The indexes of the lines in one place, in the order shown; each group keeps the pack's order. */
export function shownOrder(
  data: GameData,
  inventory: readonly InventoryEntry[],
  location: ItemLocation,
): number[] {
  return inventory
    .flatMap((e, index) =>
      e.location === location ? [{ index, group: location === 'worn' ? 0 : group(data, e) }] : [],
    )
    .sort((a, b) => a.group - b.group || a.index - b.index)
    .map((x) => x.index);
}
