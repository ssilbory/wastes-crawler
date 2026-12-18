// Raids on raider camps in the Chrome Wastes, on the Cities Without Number SRD
// (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt), with Sam's calls in docs/rules-adaptation.md
// (Chrome Wastes: Raider camps): the camp's alert, the waves at full alert, and the stolen vehicle.

/** The highest alert: the whole camp is up and coming. */
export const FULL_ALERT = 3;

/** Whether a raid begun with this much of the day spent goes in by night. */
export const byNight = (steps: number, nightStep: number): boolean => steps >= nightStep;

/** The alert after something rouses the camp. */
export const roused = (alert: number): number => Math.min(FULL_ALERT, alert + 1);

/** 2.3.1: a stirring camp is a hostile circumstance, -1 to Sneak; awake, it's a fight anyway. */
export const sneakModifier = (alert: number): number => (alert === 1 ? -1 : 0);

/** 2.4.2.2: only a camp not yet awake can be caught unawares by a party it hasn't seen. */
export const canSurprise = (alert: number): boolean => alert <= 1;

/** The waves of a full alert: up to `size` each, the first in round 1, then every `every` rounds. */
export function waves(
  pool: number,
  size: number,
  every: number,
): { round: number; count: number }[] {
  const out: { round: number; count: number }[] = [];
  for (let left = pool, i = 0; left > 0; left -= size, i++)
    out.push({ round: 1 + i * every, count: Math.min(size, left) });
  return out;
}

/** A stolen vehicle's hit points: tenths of its maximum, rounded up, at least 1 (3.9.1). */
export const rideHp = (maxHp: number, tenths: number): number =>
  Math.max(1, Math.ceil((maxHp * tenths) / 10));

/** Fuel a road hex takes a vehicle with this tank, doubled by a fault (Sam's call, Fuel). */
export const fuelPerHex = (
  tankUnits: number,
  roadSteps: number,
  stepsPerDay: number,
  fault: boolean,
): number => ((tankUnits * roadSteps) / stepsPerDay) * (fault ? 2 : 1);

/** What a garage pays for a vehicle: a percent of list, times its share of its hit points. */
export const salePrice = (list: number, percent: number, hp: number, maxHp: number): number =>
  Math.floor((((list * percent) / 100) * Math.min(hp, maxHp)) / maxHp);
