// Mages' numbers (vendor/cwn-srd/ 6.1.1 Mage Effort, 6.1.2 Mages and Cyberware, 6.1.3.1 preparing
// spells, 6.1.3.3 Overcasting, 6.1.3.4 per level effects, 6.1.3.5 the spells' own numbers).
import type { Overcast } from '../../data/schemas/cwn/index.ts';
import { rollDie } from '../dice.ts';
import type { Rng } from '../rng.ts';

/** 6.1.3.4: per level effects count at most ten levels. */
export const spellLevel = (level: number): number => Math.min(level, 10);

/**
 * 6.1.1 and 6.1.2: the higher of the Int and Wis modifiers plus Cast, at least 1, less each
 * implant's System Strain (at least 1 apiece, even for a trivial mod). Chrome can take it to 0.
 */
export function mageEffortMax(
  int: number,
  wis: number,
  cast: number,
  implantStrains: readonly number[],
): number {
  const base = Math.max(1, Math.max(int, wis) + cast);
  const cyber = implantStrains.reduce((t, s) => t + Math.max(1, s), 0);
  return Math.max(0, base - cyber);
}

/** 6.1.3.1: half the level, rounded up, plus Cast. */
export const preparedLimit = (level: number, cast: number): number => Math.ceil(level / 2) + cast;

export type OvercastOutcome = 'death' | 'mortal' | 'unconscious' | 'stunned' | 'lose-main' | 'none';

/** What each line of the 6.1.3.3 table does, in its order: the outcome and the System Strain. */
const LINES: readonly { outcome: OvercastOutcome; strain: number }[] = [
  { outcome: 'death', strain: 0 },
  { outcome: 'mortal', strain: 0 },
  { outcome: 'unconscious', strain: 4 },
  { outcome: 'stunned', strain: 2 },
  { outcome: 'lose-main', strain: 1 },
  { outcome: 'none', strain: 1 },
];

/**
 * 6.1.3.3: d20 plus Cast and the Con modifier, less 2 for a spell that commits Effort for the day,
 * read on the table.
 */
export function overcast(
  rng: Rng,
  table: readonly Overcast[],
  input: { cast: number; con: number; day: boolean },
): { total: number; outcome: OvercastOutcome; strain: number; text: string } {
  const total = rollDie(rng, 20) + input.cast + input.con - (input.day ? 2 : 0);
  const i = table.findIndex(
    (l) => (l.min === null || total >= l.min) && (l.max === null || total <= l.max),
  );
  const line = LINES[i] as (typeof LINES)[number];
  return { total, ...line, text: (table[i] as Overcast).text };
}

/** 6.1.3.5 Curse: -1, -2 from level 5, -3 from level 9. */
export const cursePenalty = (level: number): number => (level >= 9 ? 3 : level >= 5 ? 2 : 1);

/** 6.1.3.5 Heal Injury: a d6 per three caster levels, rounded up. */
export const healInjuryDice = (level: number): number => Math.ceil(spellLevel(level) / 3);

/** 6.1.3.5 Slow: a d6 per two caster levels, rounded up. */
export const slowDice = (level: number): number => Math.ceil(spellLevel(level) / 2);

/** 6.1.3.5 Haste: 1d4+1 rounds. */
export const hasteRounds = (rng: Rng): number => rollDie(rng, 4) + 1;

/** 6.1.3.5 Haste and Combat Precognition: System Strain grows with each use that day (0, 1, 2...). */
export const hasteStrain = (usedToday: number): number => usedToday;
export const precognitionStrain = (usedToday: number): number => usedToday + 1;
