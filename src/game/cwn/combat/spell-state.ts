// System Strain in a fight (vendor/cwn-srd/ 2.5.2, 6.1.3.3), and the spells that change an attack
// (6.1.3.5 Bless, Curse, Combat Precognition).
import { precognitionStrain } from '../../../rules/cwn/magic.ts';
import { freeSpot } from './spots.ts';
import type { Battle, Combatant } from './types.ts';

/** Whether it can take this much System Strain (2.5.2); those who don't track it always can. */
export const canStrain = (c: Combatant, n: number): boolean =>
  c.strain === null || c.strain.room >= n;

export function addStrain(c: Combatant, n: number): void {
  if (!c.strain || n <= 0) return;
  c.strain.taken += n;
  c.strain.room -= n;
}

/**
 * Strain it can't refuse (overcasting, 6.1.3.3): past the maximum, it falls unconscious for an
 * hour, so for the rest of the fight, and wakes on 1 hit point.
 */
export function forceStrain(b: Battle, c: Combatant, n: number): boolean {
  if (!c.strain || canStrain(c, n)) {
    addStrain(c, n);
    return true;
  }
  addStrain(c, c.strain.room);
  freeSpot(c);
  c.status = 'down';
  c.hp = 1;
  c.spell.outUntil = null;
  b.log.push(`${c.name} passes out under the System Strain.`);
  return false;
}

/** Bless and Curse on hit rolls, damage, and Shock (6.1.3.5). */
export function spellBonus(b: Battle, c: Combatant): number {
  const s = c.spell;
  const bless = s.bless !== null && b.round <= s.bless ? 1 : 0;
  const curse = s.curse !== null && b.round <= s.curse.until ? s.curse.penalty : 0;
  // A spirit's Favor (6.2.8) lasts the fight.
  return bless - curse + (s.favor ?? 0);
}

const foreseen = (c: Combatant): number => c.dayUses['combat-precognition'] ?? 0;

/** The Strain Combat Precognition would take to roll a miss again now, or null if it can't. */
export function foresightStrain(c: Combatant): number | null {
  const strain = precognitionStrain(foreseen(c));
  return c.spell.precog && canStrain(c, strain) ? strain : null;
}

/** Combat Precognition: a missed hit is rolled again, for growing Strain each use that day. */
export function foresee(b: Battle, c: Combatant): boolean {
  const strain = foresightStrain(c);
  if (strain === null) return false;
  addStrain(c, strain);
  c.dayUses = { ...c.dayUses, 'combat-precognition': foreseen(c) + 1 };
  b.log.push(`${c.name} saw that miss coming and tries again.`);
  return true;
}
