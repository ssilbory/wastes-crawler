// Crawling a site in the Chrome Wastes, on the Cities Without Number SRD (vendor/cwn-srd/): 2.2.3
// mission time and 2.3.0 saves, with Sam's calls in docs/rules-adaptation.md (Chrome Wastes: Crawl
// sites, Wandering foes, Traps).

/** How many wandering-foe checks fall due as mission time runs from one minute to another. */
export function checksDue(before: number, after: number, every: number): number {
  return Math.floor(after / every) - Math.floor(before / every);
}

/** 2.3.0: a trap's damage, halved (rounded down) on a successful Evasion save. */
export function trapDamage(damage: number, saved: boolean): number {
  return saved ? Math.floor(damage / 2) : damage;
}

/** Sam's call (Crawl time): minutes inside, as eighths of the travel day, rounded up. */
export function eighthsFor(minutes: number, minutesPerEighth: number): number {
  return Math.ceil(minutes / minutesPerEighth);
}

/** Sam's call (Restock): which stocking of a generated site a day falls in. */
export function restockEpoch(day: number, restockDays: number): number {
  return Math.floor((day - 1) / restockDays);
}
