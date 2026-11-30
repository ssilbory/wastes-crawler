// Trading and living in the Chrome Wastes' settlements, on the Cities Without Number SRD
// (vendor/cwn-srd/): 3.2.1 Lifestyles, 3.6.1 recovery times, and 3.6.8.1 cyber therapy; with Sam's
// calls in docs/rules-adaptation.md (Chrome Wastes: Prices, Selling).
import type { InstallTier } from '../../data/schemas/cwn/index.ts';

/** Sam's call (Prices): SRD prices, plus the map's markup out in the wastes, rounded up. */
export function markedUp(price: number, percent: number): number {
  return Math.ceil((price * (100 + percent)) / 100);
}

/** Sam's call (Selling): goods sell for a share of the SRD list price, rounded down. */
export function sellPrice(price: number, percent: number): number {
  return Math.floor((price * percent) / 100);
}

/** 3.6.1: recovery after surgery, in whole days (an hour's recovery takes none). */
export function recoveryDays(recovery: InstallTier['recovery']): number {
  const per = { hour: 0, day: 1, week: 7, month: 30 } as const;
  return recovery.amount * per[recovery.unit];
}

/** 3.6.8.1: a week of therapy with an NPC cyberpsychologist costs about $2,000. */
export const THERAPY_WEEK_COST = 2000;
export const THERAPY_DAYS = 7;

/** 2.5.1: a physician's one try at removing Frailty is a Heal check at difficulty 10. */
export const FRAILTY_DIFFICULTY = 10;
/** 2.5.3: a week of bed rest with medical care removes Frailty. */
export const BED_REST_DAYS = 7;

/** 3.6.1: removed implants are used, so no longer get the +1 for new cyber. */
export const NEW_CYBER_BONUS = 1;
