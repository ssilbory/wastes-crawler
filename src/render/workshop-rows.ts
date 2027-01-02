// The gear a workshop can mod, and what the party's artisans keep up (docs/rules-adaptation.md,
// Crafting and modifying gear). Pure.
import type { GameData } from '../game/character/context.ts';
import { findItem, type InventoryEntry } from '../game/character/items.ts';
import { capacity, upkeepNeed } from '../game/world/maintenance.ts';
import type { Member, World } from '../game/world/types.ts';
import { lineKeys } from './shop-rows.ts';
import { entryText } from './town-view.ts';

export interface ModLine {
  /** Stays with the line as others come and go. */
  key: string;
  line: string;
  owner: Member;
  entry: InventoryEntry;
  index: number;
}

/** Every weapon and suit of armor the party carries. */
export const modLines = (w: World, data: GameData): ModLine[] =>
  w.members.flatMap((owner) => {
    const keys = lineKeys(owner.character.inventory);
    return owner.character.inventory.flatMap((entry, index) => {
      const kind = findItem(data, entry.id)?.kind;
      if (kind !== 'weapon' && kind !== 'armor') return [];
      const line = `${owner.character.name}: ${entryText(data, entry)}`;
      return [{ key: `${owner.id} ${keys[index]}`, line, owner, entry, index }];
    });
  });

/** "Marsan can maintain 4", for each artisan. */
export const artisanLines = (w: World, data: GameData): string[] =>
  w.members.flatMap((m) => {
    const most = capacity(data, m);
    return most > 0 ? [`${m.character.name} can maintain ${most}`] : [];
  });

/** The gear that needs keeping up, and whose it is. */
export const upkeepLines = (w: World, data: GameData): { line: string; entry: InventoryEntry }[] =>
  w.members.flatMap((m) =>
    m.character.inventory.flatMap((entry) =>
      upkeepNeed(data, entry)
        ? [{ line: `${m.character.name}: ${entryText(data, entry)}`, entry }]
        : [],
    ),
  );
