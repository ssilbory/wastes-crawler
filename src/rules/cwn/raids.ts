// Raid numbers on the CWN SRD (vendor/cwn-srd/), with Sam's calls (rules-adaptation.md).
import type { Drive, RaidRules } from '../../data/schemas/cwn/index.ts';

/** The highest alert: the whole camp is up and coming. */
export const FULL_ALERT = 3;

/** Whether a raid begun with this much of the day spent goes in by night. */
export const byNight = (steps: number, nightStep: number): boolean => steps >= nightStep;

/** The alert after something rouses the camp. */
export const roused = (alert: number): number => Math.min(FULL_ALERT, alert + 1);

/** 2.3.1: a stirring camp is a hostile circumstance, -1 to Sneak; awake, sneaking is at +0. */
export const sneakModifier = (alert: number): number => (alert === 1 ? -1 : 0);

/** 2.4.2.2: only a camp not yet awake can be caught unawares by a party it hasn't seen. */
export const canSurprise = (alert: number): boolean => alert <= 1;

/** Full alert's waves: up to `size` each, from round 1, then every `every` rounds. */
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

/**
 * A camp's vehicle raid numbers (Sam's calls): its vehicle's own, if it has them, else its depth's,
 * or the last depth's for deeper camps.
 */
export function driveAt(
  drive: RaidRules['drive'],
  world: 'plain' | 'magic',
  depth: number,
  vehicle: string,
): Drive {
  const own = drive.byVehicle[vehicle];
  if (own) return own[world];
  const byDepth = drive[world];
  return byDepth[Math.min(depth, byDepth.length - 1)] as Drive;
}

/**
 * A vehicle raid's foes (2.4.8; Sam's call): round 1, the camp's vehicle with up to `aboard`
 * defenders, no more than it seats, and the rest of the first wave on foot; later waves on foot.
 */
export function driveWaves(
  pool: number,
  seats: number,
  drive: Drive,
): { aboard: number; foot: { round: number; count: number }[] } {
  const aboard = Math.min(drive.aboard, seats, pool);
  const first = Math.min(pool, Math.max(aboard, drive.waveSize));
  const later = waves(pool - first, drive.waveSize, drive.waveEvery).map((w) => ({
    round: w.round + drive.waveEvery,
    count: w.count,
  }));
  return {
    aboard,
    foot: [...(first > aboard ? [{ round: 1, count: first - aboard }] : []), ...later],
  };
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
