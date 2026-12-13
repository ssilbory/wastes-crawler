// Spell levels come from the game's spell list (src/data/spells.ts): vendor/wwn-srd/4.0 Magic and
// Spellcasting/ (4.4.0, 4.5.0, 4.6.0) plus the spells docs/rules-adaptation.md adds. A spell costs
// its level in spell points (vendor/wwn-srd/1.0 Character Creation/1.5.0 Class List/1.5.11 The
// Invoker.md) or System Strain (docs/rules-adaptation.md, Spell points and Strain casting).
import { gameSpells } from '../../data/spells.ts';
import type { Battle } from './types.ts';

/** A spell's level, for what casting it costs. */
export const spellLevel = (b: Battle, id: string): number =>
  // combat-check.ts rejects a combat spell missing from the list, so the 1 is never reached.
  gameSpells(b.data.srd, b.data.content).find((s) => s.id === id)?.level ?? 1;
