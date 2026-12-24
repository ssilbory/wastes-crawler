// What the party carries in common, for the map and dungeon screens: the purse, loot dice, and
// crafting components (docs/rules-adaptation.md, Loot dice and Plants' components).
import type { ComponentType, ItemIcon } from '../data/schemas/index.ts';
import type { GameData } from '../game/character/context.ts';
import { ladenBy, partyLoad, stashWeight, type PartyLoad } from '../game/world/party-load.ts';
import { componentName } from '../game/world/components.ts';
import type { World } from '../game/world/types.ts';
import { componentIcon } from './item-view.ts';
import { crowns } from './town-view.ts';

export interface StashLine {
  key: string;
  name: string;
  icon: ItemIcon;
  count: number;
  /** What the whole line weighs in Stowed items. */
  load: number;
  /** What one of them is called where it can be left behind, "a d6"; null where it can't. */
  leave: { sides: number; one: string } | { component: string; one: string } | null;
}

export interface StashView {
  purse: string;
  /** Loot dice by size, then components by name, scrap by type, and the rations. */
  lines: StashLine[];
  /** What the loot and components weigh, and how much is past what the party can carry. */
  weight: string;
}

export function stashView(w: World, data: GameData): StashView {
  const { lootDie, component } = data.content.equipmentRules.stash;
  const dice = w.loot.map(({ sides, count }): StashLine => {
    const name = `d${sides} loot ${count === 1 ? 'die' : 'dice'}`;
    const leave = { sides, one: `a d${sides}` };
    return { key: `d${sides}`, name, icon: 'die', count, load: count * lootDie, leave };
  });
  const parts = Object.entries(w.components)
    .map(([id, count]): StashLine => {
      const type = data.content.components.find((c) => c.id === id)?.type;
      const name = componentName(data, id);
      const leave = { component: id, one: name.toLowerCase() };
      const icon = type ? componentIcon(type) : 'sack';
      return { key: id, name, icon, count, load: count * component, leave };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  const scrap = Object.entries(w.scrap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([type, n]): StashLine => ({
      key: `scrap-${type}`,
      name: `${n} ${type} scrap`,
      icon: componentIcon(type as ComponentType),
      count: 1,
      load: 0,
      leave: null,
    }));
  const rations: StashLine[] =
    w.rations === 0
      ? []
      : [
          {
            key: 'rations',
            name: `Rations (d${w.rations} left)`,
            icon: 'rations',
            count: 1,
            load: stashWeight({ ...w, loot: [], components: {} }, data),
            leave: null,
          },
        ];
  return {
    purse: crowns(w.purse),
    lines: [...dice, ...parts, ...scrap, ...rations],
    weight: weightText(partyLoad(w, data)),
  };
}

/** "Weighs 4 Stowed items", and how far past the party's limits it is. */
export function weightText(p: PartyLoad): string {
  const base = `Weighs ${p.weight} Stowed item${p.weight === 1 ? '' : 's'}`;
  return p.overflow > 0 ? `${base}; the party is too heavy by ${p.overflow}` : base;
}

export interface LadenView {
  /** "The party is too heavy by 1.5", and "more than before the pickup" if it already was. */
  over: string;
  /** What the pickup brought, largest dice first: "1d12 + 2d6, beast hide". */
  fresh: string;
}

/** A pickup the party must choose about, while it still leaves the party too heavy. */
export function ladenView(w: World, data: GameData): LadenView | null {
  const laden = w.laden;
  const by = ladenBy(w, data);
  if (!laden || by <= 0) return null;
  const { overflow } = partyLoad(w, data);
  const sizes = [...new Set(laden.dice)].sort((a, b) => b - a);
  const dice = sizes.map((s) => `${laden.dice.filter((d) => d === s).length}d${s}`).join(' + ');
  const parts = laden.components.map((id) => componentName(data, id).toLowerCase());
  return {
    over: `The party is too heavy by ${by}${overflow > by ? ' more than before the pickup' : ''}.`,
    fresh: [dice, ...parts].filter(Boolean).join(', ') || 'nothing',
  };
}
