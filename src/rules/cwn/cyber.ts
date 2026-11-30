// Chrome Wastes cyberware, on the Cities Without Number SRD (vendor/cwn-srd/): 3.6.1 Installing
// Cyberware, 3.6.1.1 Implant Complications, 3.6.4 Cyberware Maintenance, 3.6.7 (attribute-setting
// systems, Cybernetic Infrastructure Baseline, paired eyes and ears), and 3.6.8 Cyberware Alienation.
import type { InstallTier } from '../../data/schemas/cwn/index.ts';
import { rollDie } from '../dice.ts';
import type { Rng } from '../rng.ts';

/** 3.6.1: the surgery tier for a system of this much System Strain. */
export function installTier(tiers: readonly InstallTier[], strain: number): InstallTier {
  const tier = tiers.find(
    (t) => strain >= t.minStrain && (t.maxStrain === null || strain <= t.maxStrain),
  );
  // Strains between tiers (0.05, 0.55) round up to the next one.
  return tier ?? (tiers.find((t) => t.minStrain > strain) as InstallTier);
}

export type SurgeryResult = 'success' | 'complication' | 'failure';

/** 3.6.1: success, a complication on a miss by 1 or 2, or failure on a miss by more. */
export function surgeryResult(score: number, difficulty: number): SurgeryResult {
  if (score >= difficulty) return 'success';
  return difficulty - score <= 2 ? 'complication' : 'failure';
}

/** 3.6.1.1: the d12 complication roll. */
export function rollComplication(rng: Rng): number {
  return rollDie(rng, 12);
}

/** 3.6.4: maintenance and subscriptions come to 5% of the base cost each month. */
export function monthlyMaintenance(cost: number): number {
  return Math.round(cost * 0.05);
}

/** Cybereyes and cyberears (3.6.7.5) halve the Strain of eye and ear implants. */
export function effectiveStrain(strain: number, halved: boolean): number {
  return halved ? strain / 2 : strain;
}

/** 3.6.7.1 Cybernetic Infrastructure Baseline: ignore cyber Strain up to 12 minus Constitution. */
export function strainAllowance(constitution: number, threshold: number): number {
  return Math.max(0, threshold - constitution);
}

/** 3.6.1 and 2.5.2: a subject can't accept cyber that would put their Strain past their maximum. */
export function canAcceptStrain(permanent: number, adding: number, maximum: number): boolean {
  return permanent + adding <= maximum;
}

/** "Gains a score of 14, or +2 if already 14 or higher" (up to 18), or "a score of 18". */
export function cyberScore(score: number, to: 'fourteen-or-plus-two' | 'eighteen'): number {
  if (to === 'eighteen') return 18;
  return score >= 14 ? Math.min(18, score + 2) : 14;
}

/** 3.6.8.1: Strain rounded up, plus 2 for Nerve cyber. */
export function alienationFor(strain: number, nerve: boolean): number {
  return Math.ceil(strain) + (nerve ? 2 : 0);
}

/** 3.6.8: the Wisdom score, raised by each chrome syndrome taken. */
export function alienationMaximum(wisdom: number, syndromeBonuses: readonly number[]): number {
  return wisdom + syndromeBonuses.reduce((a, b) => a + b, 0);
}

/** 3.6.8.1: an Alienation check gains a point on a d20 at or under the current Alienation. */
export function alienationCheck(rng: Rng, alienation: number): { roll: number; gained: boolean } {
  const roll = rollDie(rng, 20);
  return { roll, gained: roll <= alienation };
}
