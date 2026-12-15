// A Chrome Wastes night at camp (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Camp): job
// checks are skill checks (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 2.3.0, 2.3.1) whose
// difficulty grows with the map's depth, and what a scavenge finds. Pure.
import type { Dice } from '../../data/schemas/common.ts';
import { roll } from '../dice.ts';
import type { Rng } from '../rng.ts';

/** 2.3.1: 8, a significant challenge, plus a point per map out from the city. */
export function campDifficulty(base: number, depth: number): number {
  return base + depth;
}

/** How far a check fell short: 0 on a success. */
export function failedBy(score: number, difficulty: number): number {
  return Math.max(0, difficulty - score);
}

/** The chance that 2d6 plus the bonus meets the difficulty (2.3.0). */
export function checkChance(bonus: number, difficulty: number): number {
  let hits = 0;
  for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b + bonus >= difficulty) hits++;
  return hits / 36;
}

/** What a scavenge finds: nothing on a failure; the scrap dice on a success, and fuel on a high total. */
export function scavengeFind(
  rng: Rng,
  score: number,
  difficulty: number,
  rules: { scrap: Dice; fuelAt: number; fuel: number },
): { scrap: number; fuel: number } {
  if (score < difficulty) return { scrap: 0, fuel: 0 };
  return { scrap: roll(rng, rules.scrap).total, fuel: score >= rules.fuelAt ? rules.fuel : 0 };
}
