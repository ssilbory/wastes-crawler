// Cyberspace on the Cities Without Number SRD (vendor/cwn-srd/): 4.1.4 Running Programs, 4.1.5
// Demons, 4.2.3 Cyberspace Combat, 4.2.5 Security Levels, and 3.7.0 Shielding; with Sam's calls in
// docs/rules-adaptation.md (Chrome Wastes: Networks, Remote links).
import type { Trauma } from '../../data/schemas/cwn/index.ts';
import { rollDie } from '../dice.ts';
import type { Rng } from '../rng.ts';
import { cwnSkillCheck } from './core.ts';

/** 4.2.5: the network's difficulty, +1 once alerted, +1 for a general Subject (Sensor, Machine). */
export function securityDifficulty(base: number, alerted: boolean, general: boolean): number {
  return base + (alerted ? 1 : 0) + (general ? 1 : 0);
}

/** 4.2.1: an Int/Program check, with the Verb's modifier and any link penalties. */
export function cyberCheck(
  rng: Rng,
  int: number,
  program: number | null,
  modifier: number,
  difficulty: number,
): { score: number; success: boolean } {
  const r = cwnSkillCheck(rng, program, int, difficulty, modifier);
  return { score: r.score, success: r.success };
}

/** 4.2.3: an opposed roll: 2d6 plus a skill bonus. */
export const opposedRoll = (rng: Rng, bonus: number): number =>
  rollDie(rng, 6) + rollDie(rng, 6) + bonus;

/** 4.3.4 Stun: against a Demon, the check must reach 8 plus its skill. */
export const demonStunTarget = (skill: number): number => 8 + skill;

/** 4.3.4 Stun and Kill: 1d10 per Program (or Demon skill) level, at least 1d10. */
export function avatarDamage(rng: Rng, level: number): number {
  let total = 0;
  for (let i = 0; i < Math.max(1, level); i++) total += rollDie(rng, 10);
  return total;
}

/** 4.3.4 Kill: its damage has a Trauma Die of 1d8 and a x3 Trauma Rating. */
export const KILL_TRAUMA: Trauma = { die: { count: 1, sides: 8, modifier: 0 }, rating: 3 };

/** 3.7.0: damage comes off the deck's Shielding before the hacker's hit points. */
export function absorb(shield: number, damage: number): { shield: number; hp: number } {
  const taken = Math.min(shield, damage);
  return { shield: shield - taken, hp: damage - taken };
}

/** 4.1.4: two botched checks count as one Alert the Network; two of those set the alert off. */
export const BOTCHES_PER_ALERT = 2;
export const ALERTS_TO_TRIGGER = 2;

/** 4.3.4 Glitch: no more than one round per Program level plus two. */
export const glitchRounds = (program: number | null): number => 2 + Math.max(0, program ?? 0);

/** Sam's call (Remote links): -2 to cyberspace checks for each level between hacker and link. */
export const REMOTE_PENALTY_PER_LEVEL = -2;
export const remotePenalty = (levelsAway: number): number =>
  REMOTE_PENALTY_PER_LEVEL * Math.abs(levelsAway);
