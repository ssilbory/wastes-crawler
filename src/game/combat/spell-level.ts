// Spell levels: src/data/spells.ts (vendor/wwn-srd/4.0 Magic and Spellcasting/, 4.4.0-4.6.0).
// Plus the spells docs/rules-adaptation.md adds; Strain: its Spell points and Strain casting row.
import { gameSpells } from '../../data/spells.ts';
import type { Battle } from './types.ts';

// Points: vendor/wwn-srd/1.0 Character Creation/1.5.0 Class List/1.5.11 The Invoker.md.
/** A spell's level: its cost in points or Strain (docs/rules-adaptation.md). */
export const spellLevel = (b: Battle, id: string): number =>
  // src/data/combat-check.ts rejects any combat spell, PC or foe, off the list; 1 is never reached.
  gameSpells(b.data.srd, b.data.content).find((s) => s.id === id)?.level ?? 1;
