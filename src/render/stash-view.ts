// What the party carries in common, for the map and dungeon screens: the purse, loot dice, and
// crafting components (docs/rules-adaptation.md, Loot dice and Plants' components).
import type { GameData } from '../game/character/context.ts';
import { componentName } from '../game/world/components.ts';
import { ladenBy, partyLoad, type PartyLoad } from '../game/world/party-load.ts';
import type { World } from '../game/world/types.ts';
import { crowns, lootText } from './town-view.ts';

export interface StashView {
  purse: string;
  loot: string;
  /** "Ironwood heart ×2", by name. */
  components: string[];
  /** Salvaged fractions short of a whole part: "0.75 metal, 0.5 wood", or none. */
  scrap: string | null;
  /** What the loot and components weigh, and how much is past what the party can carry. */
  weight: string;
  /** Each die size and component that can be left behind. */
  dice: { sides: number; label: string }[];
  parts: { id: string; label: string }[];
}

export function stashView(w: World, data: GameData): StashView {
  return {
    purse: crowns(w.purse),
    loot: lootText(w.loot),
    components: Object.entries(w.components)
      .map(([id, n]) => `${componentName(data, id)}${n > 1 ? ` ×${n}` : ''}`)
      .sort(),
    scrap:
      Object.entries(w.scrap)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([type, n]) => `${n} ${type}`)
        .join(', ') || null,
    weight: weightText(partyLoad(w, data)),
    dice: w.loot.map((d) => ({ sides: d.sides, label: `d${d.sides}` })),
    parts: Object.keys(w.components)
      .map((id) => ({ id, label: componentName(data, id) }))
      .sort((a, b) => a.label.localeCompare(b.label)),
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
