// Covering fire and pins (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 3.4.1.1 burst fire,
// 3.4.1.2 suppressive fire, 3.4.2 and 3.4.4 "#"; Sam's calls, docs/rules-adaptation.md, Chrome
// Wastes: Covering fire and Pin).
import type { CwnWeapon } from '../../data/schemas/cwn/index.ts';
import { BAND_METERS, type Band } from './bands.ts';

/** 3.4.1.2: twice the rounds of a shot. */
export const SUPPRESS_ROUNDS = 2;
/** House rule (Pin): off a pinned fighter's ranged attacks. */
export const PIN_HIT = -2;

/** What a gun needs to fire to suppress: something to brace on (3.4.2), or a fixed mount (3.4.4). */
export type Suppress = 'braced' | 'fixed';

/** A weapon line's part of it, or nothing for the guns that can't. */
export const suppressing = (
  w: Pick<CwnWeapon, 'suppress' | 'category'>,
): { suppress?: Suppress } =>
  w.suppress ? { suppress: w.category === 'firearm' ? 'braced' : 'fixed' } : {};

/** 3.4.1.2: half the damage, rounded up. */
export const halfUp = (damage: number): number => Math.ceil(Math.max(0, damage) / 2);

export const inNormalRange = (range: { normal: number } | null, at: Band): boolean =>
  range !== null && BAND_METERS[at] <= range.normal;
