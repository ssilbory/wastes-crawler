// Chrome Wastes injury, on the Cities Without Number SRD (vendor/cwn-srd/): 2.5.1 Mortal Injury
// and Stabilization, 2.5.2 System Strain, 2.5.4 First Aid, 2.5.6 Major Injuries.
import { rollDie } from '../dice.ts';
import type { Rng } from '../rng.ts';

/** 2.5.1: a Mortally Injured PC dies at the end of the sixth round unless stabilized. */
export const CWN_MORTAL_ROUNDS = 6;

/** 2.5.1: difficulty 8 plus full rounds since the fall, +2 without a medkit or tools. */
export function cwnStabilizeDifficulty(roundsSinceFall: number, hasMedkit: boolean): number {
  return 8 + roundsSinceFall + (hasMedkit ? 0 : 2);
}

/** 2.5.1: a physician's one try to remove Frailty, with a medkit and an hour's work. */
export const CWN_REMOVE_FRAIL_DIFFICULTY = 10;

export type ZeroHpOutcome = 'dead' | 'mortally-injured' | 'major-injury-risk' | 'incapacitated';

export interface ZeroHpInput {
  /** 2.5.1.3: brought down by non-lethal damage. */
  nonLethal: boolean;
  /** 2.5.1: dropped again while Frail. */
  frail: boolean;
  /** 2.5.1.1: an NPC not important enough to merit a name. */
  nameless: boolean;
  /** 2.5.1.2: an injury no one could reasonably survive. */
  catastrophic: boolean;
  /** 2.5.6: took a Traumatic Hit earlier in this scene. */
  traumatizedThisScene: boolean;
}

/** What reaching zero hit points means, before any Physical save for a Major Injury. */
export function cwnZeroHp(input: ZeroHpInput): ZeroHpOutcome {
  if (input.nonLethal) return 'incapacitated';
  if (input.catastrophic || input.frail || input.nameless) return 'dead';
  return input.traumatizedThisScene ? 'major-injury-risk' : 'mortally-injured';
}

export type MajorInjury =
  | 'instant-death'
  | 'internal-damage'
  | 'brain-damage'
  | 'eye-damage'
  | 'gut-wound'
  | 'right-leg'
  | 'left-leg'
  | 'right-arm'
  | 'left-arm'
  | 'system-damage'
  | 'flesh-wound';

const MAJOR_INJURIES: readonly MajorInjury[] = [
  'instant-death',
  'internal-damage',
  'brain-damage',
  'eye-damage',
  'gut-wound',
  'right-leg',
  'left-leg',
  'right-arm',
  'left-arm',
  'system-damage',
  'flesh-wound',
  'flesh-wound',
];

/** 2.5.6: 1d12 plus any modifier, held between 1 and 12, on the Major Injury table. */
export function rollMajorInjury(rng: Rng, modifier = 0): { roll: number; injury: MajorInjury } {
  const r = Math.max(1, Math.min(12, rollDie(rng, 12) + modifier));
  return { roll: r, injury: MAJOR_INJURIES[r - 1] as MajorInjury };
}

/** 2.5.2: a character can hold System Strain up to their Constitution score. */
export function cwnCanAddStrain(current: number, add: number, constitution: number): boolean {
  return current + add <= constitution;
}

/** 2.5.2: the maximum System Strain of an NPC, who has no Constitution score: an average one. */
export const NPC_STRAIN_MAX = 10;

/** 2.5.4: 1d6 plus Heal skill, or 1d6-1 with no Heal at all; each use adds 1 System Strain. */
export function cwnFirstAid(rng: Rng, healSkill: number | null): number {
  return Math.max(0, rollDie(rng, 6) + (healSkill ?? -1));
}
