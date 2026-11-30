// Character advancement on the Cities Without Number SRD (vendor/cwn-srd/ 2.7.0, 2.7.1): the fast
// experience track (Sam's call), new hit points, skill points and what skill levels cost, attribute
// boosts, and the levels that bring a Focus or an Edge.
import { rollDie } from '../dice.ts';
import type { Rng } from '../rng.ts';

/** 2.7.0: total experience for each level on the fast track, from level 1. */
export const FAST_XP = [0, 3, 6, 12, 18, 27, 39, 54, 72, 93] as const;
export const MAX_LEVEL = 10;

/** The level a total of experience reaches. */
export function levelForXp(xp: number): number {
  return FAST_XP.filter((need) => xp >= need).length;
}

/**
 * 2.7.1.1: roll 1d6 a level (1d6+2 with Hard to Kill), each die plus the Con modifier but never
 * below 1; take the roll if it beats the current maximum, else the maximum rises by one.
 */
export function levelHp(
  rng: Rng,
  level: number,
  con: number,
  hardToKill: boolean,
  current: number,
): number {
  let total = 0;
  for (let i = 0; i < level; i++)
    total += Math.max(1, rollDie(rng, 6) + (hardToKill ? 2 : 0) + con);
  return total > current ? total : current + 1;
}

/** 2.7.1.4: three skill points a level, four with Educated. */
export const skillPointsPerLevel = (educated: boolean): number => (educated ? 4 : 3);

/** 2.7.1.4: a skill level's cost in points, and the character level it needs. */
export const SKILL_COST = [1, 2, 3, 4, 5] as const;
export const SKILL_MIN_LEVEL = [1, 1, 3, 6, 9] as const;
export const MAX_SKILL = 4;

/** Why a skill can't go up to `to` (0 to 4) at this character level, or null. */
export function skillRaiseProblem(to: number, level: number): string | null {
  if (to > MAX_SKILL) return 'skills stop at level-4';
  const min = SKILL_MIN_LEVEL[to] as number;
  return level < min ? `level-${to} needs character level ${min}` : null;
}

/** 2.7.1.5: the nth boost (1-based) costs n points; the 3rd, 4th, and 5th need levels 3, 6, 9. */
export const MAX_BOOSTS = 5;
export function boostProblem(next: number, level: number, underdog: boolean): string | null {
  if (underdog) return 'the Underdog Rule rules out attribute boosts';
  if (next > MAX_BOOSTS) return 'five boosts at most';
  const min = [1, 1, 3, 6, 9][next - 1] as number;
  return level < min ? `a boost number ${next} needs character level ${min}` : null;
}

/** 2.7.1.6: a Focus level at levels 2, 5, 7, and 10; a third Edge at level 5. */
export const FOCUS_LEVELS = [2, 5, 7, 10] as const;
export const EDGE_LEVEL = 5;
/** 2.7.1.6: a Focus taken by advancing grants its bonus skill as three skill points toward it. */
export const FOCUS_SKILL_POINTS = 3;
