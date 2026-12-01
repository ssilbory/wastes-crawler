// Chrome Wastes character creation, on the Cities Without Number SRD (vendor/cwn-srd/): 1.1.1
// Generating Attributes, 1.2.2 Gaining Skills in Character Creation, 1.3.1 Background Skills (attribute
// bonuses), 1.5.1 The Underdog Rule, and 1.7.4 Pick a Free Skill.
import type { Attribute } from '../../data/schemas/index.ts';
import { rollDice } from '../dice.ts';
import type { Rng } from '../rng.ts';
import type { CwnScores } from './core.ts';

export const CWN_ATTRIBUTES: readonly Attribute[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
export const PHYSICAL: readonly Attribute[] = ['str', 'dex', 'con'];
export const MENTAL: readonly Attribute[] = ['int', 'wis', 'cha'];
export const COMBAT_SKILLS: readonly string[] = ['shoot', 'stab', 'punch'];

/** 1.1.1: the optional array, divided as the player likes. */
export const CWN_ARRAY: readonly number[] = [14, 12, 11, 10, 9, 7];
/** 1.1.1: a rolled score the player may replace with 14. */
export const SUBSTITUTE_SCORE = 14;
/** 1.3.1: no attribute can be raised above 18. */
export const MAX_SCORE = 18;

/** 1.1.1: 3d6 for each attribute, in order. */
export function rollCwnScores(rng: Rng): number[] {
  return CWN_ATTRIBUTES.map(() => rollDice(rng, 3, 6).reduce((a, b) => a + b, 0));
}

/** Whether six scores are the 1.1.1 array in some order. */
export function isCwnArray(scores: readonly number[]): boolean {
  const sorted = [...scores].sort((a, b) => b - a);
  return sorted.length === CWN_ARRAY.length && sorted.every((s, i) => s === CWN_ARRAY[i]);
}

export type Skills = Readonly<Record<string, number>>;

/**
 * 1.2.2: the first pick of a skill gives level-0, the second level-1; nobody starts above level-1,
 * so a further pick is refused and the player picks another skill. 1.7.4's free skill works the same.
 */
export function addCreationSkill(skills: Skills, skill: string): Skills | 'already-level-1' {
  const current = Object.hasOwn(skills, skill) ? skills[skill] : undefined;
  if (current === undefined) return { ...skills, [skill]: 0 };
  if (current === 0) return { ...skills, [skill]: 1 };
  return 'already-level-1';
}

export type AttributePool = 'physical' | 'mental' | 'any';
export type Allocation = Partial<Record<Attribute, number>>;

/**
 * 1.3.1: a Growth bonus goes to one attribute of its pool, or a +2 splits between two; none may
 * pass 18. Null when the allocation is valid, else why not.
 */
export function attributeBonusProblem(
  scores: CwnScores,
  amount: number,
  pool: AttributePool,
  allocation: Allocation,
): string | null {
  const allowed = pool === 'physical' ? PHYSICAL : pool === 'mental' ? MENTAL : CWN_ATTRIBUTES;
  const parts = Object.entries(allocation) as [Attribute, number][];
  if (parts.some(([a]) => !allowed.includes(a)))
    return `only ${pool} attributes can take this bonus`;
  if (parts.some(([, v]) => !Number.isInteger(v) || v < 1))
    return 'each part must be a whole point';
  if (parts.length > 2) return 'a bonus can be split between at most two attributes';
  if (parts.reduce((sum, [, v]) => sum + v, 0) !== amount) return `the bonus is +${amount} in all`;
  if (parts.some(([a, v]) => scores[a] + v > MAX_SCORE)) return 'no attribute can go above 18';
  return null;
}

/** 1.5.1: attribute modifiers summing to -1 or less allow a bonus Edge. */
export function underdogEligible(modifiers: Record<Attribute, number>): boolean {
  return CWN_ATTRIBUTES.reduce((sum, a) => sum + modifiers[a], 0) <= -1;
}
