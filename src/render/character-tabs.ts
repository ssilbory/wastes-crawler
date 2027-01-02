// The tabs of a character's sheet (src/ui/builder/SheetTabs.tsx). Pure.
import type { Character } from '../data/schemas/index.ts';
import type { GameData } from '../game/character/context.ts';
import { characterSheet } from '../game/character/derived.ts';

export type CharacterTab = 'summary' | 'skills' | 'magic' | 'forms' | 'gear';

const TABS: readonly { key: CharacterTab; label: string }[] = [
  { key: 'summary', label: 'Summary' },
  { key: 'skills', label: 'Skills and foci' },
  { key: 'magic', label: 'Magic' },
  { key: 'forms', label: 'Forms' },
  { key: 'gear', label: 'Gear' },
];

/** The tabs with something in them: the summary and the gear, which has their attacks, always. */
export function characterTabs(data: GameData, c: Character) {
  const has: Record<CharacterTab, boolean> = {
    summary: true,
    skills: Object.keys(c.skills).length + c.foci.length > 0,
    magic: characterSheet(c, data).magic !== null,
    forms: (c.forms ?? []).length > 0,
    gear: true,
  };
  return TABS.filter((t) => has[t.key]);
}
