// Races as backgrounds in games with magic (Sam's calls, docs/rules-adaptation.md, Chrome Wastes
// races): each one's trait, and what cyber costs them.
import type { Race, RaceTrait } from '../../data/schemas/cwn/index.ts';
import type { ChromeRules } from './evaluate.ts';

export const raceOf = (rules: ChromeRules, background: string | null): Race | null =>
  rules.magic.races.find((r) => r.id === background) ?? null;

export const hasTrait = (
  rules: ChromeRules,
  o: { background: string | null },
  trait: RaceTrait,
): boolean => raceOf(rules, o.background)?.trait === trait;

/** Strain each system adds for the race, and Iron Body's +1 to the maximum. */
export function raceCyber(
  rules: ChromeRules,
  background: string | null,
): { strain: number; strainMax: number } {
  const race = raceOf(rules, background);
  return { strain: race?.cyberStrain ?? 0, strainMax: race?.trait === 'iron-body' ? 1 : 0 };
}

/** A cyber price for the race: so many percent more than list, rounded. */
export function racePrice(rules: ChromeRules, background: string | null, cost: number): number {
  const pct = raceOf(rules, background)?.cyberCostPercent ?? 0;
  return Math.round((cost * (100 + pct)) / 100);
}

/** Keen Senses: +1 to Notice. */
export const raceNotice = (rules: ChromeRules, o: { background: string | null }): number =>
  hasTrait(rules, o, 'keen-senses') ? 1 : 0;

/** Small Target: +1 ranged AC. */
export const raceRangedAc = (rules: ChromeRules, background: string | null): number =>
  raceOf(rules, background)?.trait === 'small-target' ? 1 : 0;
