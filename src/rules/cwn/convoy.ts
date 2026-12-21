// A convoy of the rig and kept vehicles (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 3.9.0,
// 3.9.1, 2.6.2), with the house rules in docs/rules-adaptation.md (Chrome Wastes: Kept vehicles).

/** Vehicles the convoy can tow: one behind the rig and one behind each vehicle with a driver. */
export const towRoom = (driven: number): number => 1 + driven;

/** How many towed vehicles the convoy has past what it can tow; 0 when it can move. */
export const overTow = (towed: number, driven: number): number =>
  Math.max(0, towed - towRoom(driven));

/**
 * One hex's fuel for vehicles that each burn their own tank first, then the shared jerrycans:
 * the tanks and jerrycans after it, or null when the jerrycans can't make up what the tanks lack.
 */
export function drawFuel(
  tanks: readonly number[],
  burns: readonly number[],
  cans: number,
): { tanks: number[]; cans: number } | null {
  const short = burns.reduce((s, burn, i) => s + Math.max(0, burn - (tanks[i] ?? 0)), 0);
  if (short > cans + 1e-9) return null;
  return {
    tanks: burns.map((burn, i) => Math.max(0, (tanks[i] ?? 0) - burn)),
    cans: Math.max(0, cans - short),
  };
}

/** Fuel the jerrycans would still need for one hex, past what they hold; 0 when they suffice. */
export function fuelShort(
  tanks: readonly number[],
  burns: readonly number[],
  cans: number,
): number {
  const short = burns.reduce((s, burn, i) => s + Math.max(0, burn - (tanks[i] ?? 0)), 0);
  return short - cans > 1e-9 ? short - cans : 0;
}

/** 3.9.1, at the house price: a garage's bill for the hit points a vehicle lacks. */
export const repairBill = (missing: number, perHp: number): number => Math.max(0, missing) * perHp;

/** Mending a fault: a percent of the model's list price, rounded up. */
export const mendBill = (list: number, percent: number): number =>
  Math.ceil((list * percent) / 100);

/** 2.6.2: a convoy runs at its slowest vehicle's Speed; the first of the slowest, on a tie. */
export function slowest(speeds: readonly number[]): number {
  const least = Math.min(...speeds);
  return speeds.indexOf(least);
}
