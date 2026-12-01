// Converting a WWN stat line (vendor/wwn-srd/5.0 Monsters and Foes/Monster and NPC Stats.md) to
// CWN form (vendor/cwn-srd/ 5.2.0 NPC stat blocks: Trauma Target, Soak, ranged and melee AC,
// Trauma Dice), by one rule (Sam's call, docs/rules-adaptation.md, Chrome Wastes foes).
import type { Dice } from '../../data/schemas/index.ts';

/** WWN rolls a d8 a hit die; a CWN stat block lists the average, rounded. */
export const WWN_HP_PER_HD = 4.5;
/** Sam's call: undead zombies have twice a normal human's hit points. */
export const UNDEAD_HP_FACTOR = 2;

export function convertedHp(hd: number, undead: boolean): number {
  return Math.round(hd * WWN_HP_PER_HD * (undead ? UNDEAD_HP_FACTOR : 1));
}

/** CWN 2.4.6.3's usual 6, a point more for each four hit dice of bulk. */
export function convertedTraumaTarget(hd: number): number {
  return 6 + Math.floor(hd / 4);
}

/** A natural attack's Trauma: 1d6 at x2, or x3 when it can deal 10 or more. */
export function naturalTrauma(damage: Dice): { die: Dice; rating: number } {
  const most = damage.count * damage.sides + damage.modifier;
  return { die: { count: 1, sides: 6, modifier: 0 }, rating: most >= 10 ? 3 : 2 };
}

/** Sam's call: bullets do half damage to undead zombies. */
export const halfDamage = (damage: number): number => Math.floor(damage / 2);
