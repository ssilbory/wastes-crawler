// Chrome Wastes core rolls, on the Cities Without Number SRD (vendor/cwn-srd/): 1.1.2 Attribute
// Modifiers, 2.2.0 Saving Throws, 2.2.1 NPC Saving Throws, 2.3.0 to 2.3.4 Skill Checks, 5.1.0
// Reaction Rolls, 5.2.0 Morale Checks. Plain SRD rules: no WWN house rules apply here.
import type { Attribute } from '../../data/schemas/index.ts';
import { rollDice, rollDie } from '../dice.ts';
import type { Rng } from '../rng.ts';

export type CwnScores = Record<Attribute, number>;

/** 1.1.2: 3 is -2, 4-7 -1, 8-13 +0, 14-17 +1, 18 +2. Bonuses can't pass +2 or -2 unless `cap` allows. */
export function cwnModifier(score: number, bonus = 0, cap = 2): number {
  if (!Number.isFinite(score)) throw new RangeError(`not an attribute score: ${score}`);
  const base = score <= 3 ? -2 : score <= 7 ? -1 : score <= 13 ? 0 : score <= 17 ? 1 : 2;
  return bonus === 0 ? base : Math.max(-2, Math.min(cap, base + bonus));
}

export type CwnSave = 'physical' | 'evasion' | 'mental' | 'luck';

const SAVE_ATTRIBUTES: Record<CwnSave, readonly Attribute[]> = {
  physical: ['str', 'con'],
  evasion: ['dex', 'int'],
  mental: ['wis', 'cha'],
  luck: [],
};

/** 2.2.0: 16 minus level and the better of the save's two attribute modifiers; Luck uses none. */
export function cwnSaveTarget(
  level: number,
  modifiers: Record<Attribute, number>,
  save: CwnSave,
): number {
  const attrs = SAVE_ATTRIBUTES[save];
  const best = attrs.length === 0 ? 0 : Math.max(...attrs.map((a) => modifiers[a]));
  return 16 - level - best;
}

/** 2.2.1: 15 minus half the hit dice, rounded down. */
export function cwnNpcSaveTarget(hitDice: number): number {
  return 15 - Math.floor(hitDice / 2);
}

export interface CwnSaveResult {
  natural: number;
  score: number;
  success: boolean;
}

/** 2.2.0: d20 at or over the target; a natural 1 always fails and a natural 20 always succeeds. */
export function cwnSave(rng: Rng, target: number, modifier = 0): CwnSaveResult {
  const natural = rollDie(rng, 20);
  const score = natural + modifier;
  return { natural, score, success: natural === 20 || (natural !== 1 && score >= target) };
}

/** 2.2.0: the chance a save fails, from 0.05 to 0.95. */
export const cwnSaveFails = (target: number): number => Math.max(1, Math.min(19, target - 1)) / 20;

/** 2.3.0: lacking even level-0 in the skill is -1. */
export const CWN_UNTRAINED_CHECK = -1;

export interface CwnCheckResult {
  dice: number[];
  score: number;
  success: boolean;
}

/** 2.3.0: 2d6 plus skill and attribute modifier, at or over the difficulty. Null skill is untrained. */
export function cwnSkillCheck(
  rng: Rng,
  skill: number | null,
  attributeModifier: number,
  difficulty: number,
  modifier = 0,
): CwnCheckResult {
  const dice = rollDice(rng, 2, 6);
  const score =
    (dice[0] as number) +
    (dice[1] as number) +
    (skill ?? CWN_UNTRAINED_CHECK) +
    attributeModifier +
    modifier;
  return { dice, score, success: score >= difficulty };
}

/** 2.3.2: an NPC adds its Skill bonus when the task suits it, +0 if not, -1 if it is ill-suited. */
export function cwnNpcCheck(rng: Rng, bonus: number, difficulty: number): CwnCheckResult {
  return cwnSkillCheck(rng, 0, bonus, difficulty);
}

/** 2.3.3: any number of successful aiders grant +1 in all. */
export function cwnAid(results: readonly boolean[]): number {
  return results.some(Boolean) ? 1 : 0;
}

/** 2.3.4: the higher roll wins, and the PC wins ties. */
export function cwnPcWinsOpposed(pc: number, other: number): boolean {
  return pc >= other;
}

export type CwnReaction = 'violent' | 'hostile' | 'neutral' | 'friendly' | 'helpful';

/** 5.1.0: 2d6 plus the spokesman's Charisma modifier. */
export function cwnReaction(
  rng: Rng,
  chaModifier: number,
): { roll: number; reaction: CwnReaction } {
  const roll = rollDie(rng, 6) + rollDie(rng, 6) + chaModifier;
  const reaction: CwnReaction =
    roll <= 2
      ? 'violent'
      : roll <= 5
        ? 'hostile'
        : roll <= 8
          ? 'neutral'
          : roll <= 11
            ? 'friendly'
            : 'helpful';
  return { roll, reaction };
}

/** 5.2.0: 2d6 equal to or above the Morale score breaks the NPC. A modifier beyond ±2 is advised against. */
export function cwnMoraleBreaks(rng: Rng, morale: number, modifier = 0): boolean {
  return cwnBreaks(cwnMoraleRoll(rng), morale, modifier);
}

/** 5.2.1: one 2d6 roll for a group's Morale check, read against each member's score. */
export function cwnMoraleRoll(rng: Rng): number {
  return rollDie(rng, 6) + rollDie(rng, 6);
}

export function cwnBreaks(roll: number, morale: number, modifier = 0): boolean {
  return roll + modifier >= morale;
}
