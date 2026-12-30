// Travel in the Chrome Wastes (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Speed, Fuel,
// Currency, Encounters), with CWN 2.5.3 natural healing.
import { rollDie } from '../dice.ts';
import type { Rng } from '../rng.ts';

/** Eighths of a day a hex takes: a highway is quicker than open ground. */
export function hexSteps(
  road: boolean,
  travel: { roadSteps: number; offroadSteps: number },
): number {
  return road ? travel.roadSteps : travel.offroadSteps;
}

/** Fuel a hex burns: a full tank lasts a whole day of driving. */
export function fuelForSteps(tankUnits: number, steps: number, stepsPerDay: number): number {
  return (tankUnits * steps) / stepsPerDay;
}

/** Whole fuel units siphoned from a tank: a percent of it, rounded down. */
export function siphonUnits(tankUnits: number, percent: number): number {
  return Math.floor((tankUnits * percent) / 100);
}

/** What a parked rig holds that thieves want. */
export type RigStores = Record<'spare' | 'tank' | 'bullets' | 'scrap', number>;

/**
 * What thieves take from a parked rig (docs/rules-adaptation.md, Chrome Wastes: Rig nights), by
 * percents, and the percent of that a guarded rig loses: whole bullets and scrap, rounded down.
 */
export function thievesTake(held: RigStores, percents: RigStores, of = 100): RigStores {
  const share = (k: keyof RigStores) => (held[k] * percents[k] * of) / 10000;
  return {
    spare: share('spare'),
    tank: share('tank'),
    bullets: Math.floor(share('bullets')),
    scrap: Math.floor(share('scrap')),
  };
}

/** 1 in N on entering a hex. */
export function encounterCheck(rng: Rng, odds: number): boolean {
  return rollDie(rng, odds) === 1;
}

/** Picks an index by weight. */
export function weightedPick(rng: Rng, weights: readonly number[]): number {
  let roll = rollDie(
    rng,
    weights.reduce((a, b) => a + b, 0),
  );
  for (let i = 0; i < weights.length; i++) {
    roll -= weights[i] as number;
    if (roll <= 0) return i;
  }
  throw new Error('no weights');
}

/**
 * How many of a group's foes come for a crew this size (docs/rules-adaptation.md, Chrome Wastes:
 * Mixed groups): all of them for a full crew, none for one of `alone` or fewer, and an even share
 * for each operator between, rounded down.
 */
export function foesForCrew(foes: number, crew: number, full: number, alone: number): number {
  const beyond = Math.min(full, Math.max(alone, crew)) - alone;
  return Math.floor((foes * beyond) / (full - alone));
}

/** What bullets and scrap are worth in dollars. */
export function dollarValue(
  goods: { bullets: number; scrap: number },
  currency: { bullet: number; scrap: number },
): number {
  return goods.bullets * currency.bullet + goods.scrap * currency.scrap;
}

/** CWN 2.5.3: a night's rest heals hit points equal to the character's level. */
export function naturalHealing(level: number): number {
  return level;
}
