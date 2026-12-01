// Chrome Wastes operators, on the Cities Without Number SRD (vendor/cwn-srd/): 1.7.1 Record
// Maximum Hit Points, 1.7.2 Record Attack Bonus, and the Hard To Kill and On Target Edges (1.5.2).
import { rollDie } from '../dice.ts';
import type { Rng } from '../rng.ts';

/** 1.7.1: 1d6 plus the Constitution modifier, at least 1; Hard To Kill adds 2. */
export function cwnFirstLevelHp(rng: Rng, conModifier: number, hardToKill: boolean): number {
  return Math.max(1, rollDie(rng, 6) + conModifier + (hardToKill ? 2 : 0));
}

/** 1.7.2 and On Target: half the level, rounded down, or the full level with On Target. */
export function cwnAttackBonus(level: number, onTarget: boolean): number {
  return onTarget ? level : Math.floor(level / 2);
}

/** 2.4.6.3 and Hard To Kill: the base Trauma Target of 6 becomes 7. */
export function cwnTraumaTarget(hardToKill: boolean, armorModifier: number): number {
  return (hardToKill ? 7 : 6) + armorModifier;
}
