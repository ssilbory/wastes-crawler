// Chrome Wastes range bands (Sam's call, docs/rules-adaptation.md, Chrome Wastes: Range bands): an
// abstraction of CWN's meters (vendor/cwn-srd/ 2.4.4 movement, 2.4.5.2 range and melee penalties).

// Extreme, 200 meters, is for vehicles only, the last band before getting away (Sam's call,
// 2026-11-29, docs/rules-adaptation.md, Chrome Wastes: Driving for range).
export type Band = 'melee' | 'close' | 'far' | 'extreme';
export const BANDS: readonly Band[] = ['melee', 'close', 'far', 'extreme'];

/** The meters each band stands for, read against a weapon's normal and long range. */
export const BAND_METERS: Record<Band, number> = { melee: 2, close: 10, far: 50, extreme: 200 };

const rank = (b: Band): number => BANDS.indexOf(b);

/** Two foes are as far apart as the farther of them; only two in the melee band are in melee. */
export function distance(a: Band, b: Band): Band {
  return BANDS[Math.max(rank(a), rank(b))] as Band;
}

/**
 * A Move action (2.4.4 Run, 10 meters) shifts one band toward or away from the foe, no farther
 * than far on foot; a vehicle's driving goes out to extreme and never into melee.
 */
export function step(
  band: Band,
  toward: boolean,
  inner: Band = 'melee',
  outer: Band = 'far',
): Band {
  const at = Math.min(rank(outer), Math.max(rank(inner), rank(band) + (toward ? -1 : 1)));
  return BANDS[at] as Band;
}

/** Is `a` nearer than `b`? */
export const nearer = (a: Band, b: Band): boolean => rank(a) < rank(b);

export type RangeCheck = { ok: false } | { ok: true; modifier: number };

/** 2.4.5.2: past normal range, up to long range, is -2; past long range can't be shot. */
export function rangeModifier(range: { normal: number; max: number }, at: Band): RangeCheck {
  const meters = BAND_METERS[at];
  if (meters > range.max) return { ok: false };
  return { ok: true, modifier: meters > range.normal ? -2 : 0 };
}

/** 2.4.5.2: one-handed guns and thrown weapons are -4 in melee; two-handed guns can't fire. */
export function inMeleeModifier(twoHanded: boolean): RangeCheck {
  return twoHanded ? { ok: false } : { ok: true, modifier: -4 };
}

/** 2.4.5.2 cover: half cover is -2 to ranged attacks; there's none in the melee band. */
export const HALF_COVER = -2;
/** 2.4.5.2: almost completely behind cover. */
export const HEAVY_COVER = -4;
/** 2.4.5.2: a Gunlink ignores so much of cover's penalty. */
export const GUNLINK_COVER = 2;

/** 2.4.4 Charge: +2 to hit, and -2 to the charger's ACs until the round ends. */
export const CHARGE_HIT = 2;
export const CHARGE_AC = -2;
/** 2.4.4 Total Defense: +2 to both ACs and immune to Shock until the next turn. */
export const TOTAL_DEFENSE_AC = 2;
/** 3.4.2: burst fire spends three rounds for +2 to hit and damage. */
export const BURST_ROUNDS = 3;
export const BURST_BONUS = 2;
