// Spell levels: src/data/spells.ts (vendor/wwn-srd/4.0 Magic and Spellcasting/, 4.4.0-4.6.0).
import { gameSpells } from '../../data/spells.ts';
import type { Battle } from './types.ts';

/** A spell's level: its cost in points (Invoker, 1.5.11) or Strain (docs/rules-adaptation.md). */
export const spellLevel = (b: Battle, id: string): number =>
  // src/data/combat-check.ts rejects any combat spell, PC or foe, off the list; 1 is never reached.
  gameSpells(b.data.srd, b.data.content).find((s) => s.id === id)?.level ?? 1;
