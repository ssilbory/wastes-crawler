// Chrome Wastes vehicles, on the Cities Without Number SRD (vendor/cwn-srd/): 2.4.8 Vehicle Combat
// (AC, Armor, destruction, crashes, ramming), 2.6.2 Vehicle Chases, and 3.9.1 Repairing and Running
// Vehicles; with the house rules in docs/rules-adaptation.md (Chrome Wastes: Disabled, Fuel).
import type { Trauma } from '../../data/schemas/cwn/index.ts';
import { rollDie } from '../dice.ts';
import type { Rng } from '../rng.ts';

/** 2.4.8: a stationary vehicle's AC is 4 lower. */
export const STATIONARY_AC = -4;
/** 2.4.8: firing personal weapons out of a moving vehicle's window. */
export const WINDOW_FIRE_PENALTY = -4;

/** 2.4.8: a moving vehicle adds its driver's Drive skill to its AC; a stationary one takes -4. */
export function vehicleAc(ac: number, moving: boolean, drive: number | null): number {
  return moving ? ac + (drive ?? 0) : ac + STATIONARY_AC;
}

/** 2.4.8 and 3.9.3: Armor comes off the damage after any Traumatic Hit's multiplier. */
export function damageThroughArmor(damage: number, armor: number): number {
  return Math.max(0, damage - armor);
}

export type Immunity = 'none' | 'heavy-only' | 'tank';

/**
 * 3.9.0: "*" vehicles are harmed only by Heavy weapons or ones that make Traumatic Hits on
 * vehicles; a tank ("**") only by what can reasonably harm it, read here as the latter alone.
 */
export function canHarmVehicle(
  immunity: Immunity,
  weapon: { category: string; vsMachines: boolean },
): boolean {
  if (immunity === 'none') return true;
  if (immunity === 'tank') return weapon.vsMachines;
  return weapon.vsMachines || weapon.category === 'heavy' || weapon.category === 'vehicle';
}

export type CrashOutcome = 'unhurt' | 'half-hp' | 'mortally-wounded';

/**
 * 2.4.8.2: each passenger rolls Physical and Luck saves. Both made: unhurt; one failed: damage of
 * half their maximum HP; both failed: Mortally Wounded, with a Major Injury if they survive.
 */
export function crashOutcome(physicalSaved: boolean, luckSaved: boolean): CrashOutcome {
  if (physicalSaved && luckSaved) return 'unhurt';
  return physicalSaved || luckSaved ? 'half-hp' : 'mortally-wounded';
}

/** 2.4.8.1: passengers take the hit that wrecked the vehicle, halved on a Luck save. */
export function wreckDamage(damage: number, luckSaved: boolean): number {
  return luckSaved ? Math.floor(damage / 2) : damage;
}

/**
 * 2.4.8.4: a vehicle in a ram takes the other's maximum HP, less its own Armor. Sam's call (Ram
 * Plate): a plated rammer takes half of that, rounded down; the plate doesn't help the rammed.
 */
export function ramDamage(otherMaxHp: number, armor: number, plated: boolean): number {
  const through = damageThroughArmor(otherMaxHp, armor);
  return plated ? Math.floor(through / 2) : through;
}

/** 2.4.8.4: a rammed person takes the vehicle's maximum HP, with this Trauma Die. */
export const RAM_TRAUMA: Trauma = { die: { count: 1, sides: 12, modifier: 0 }, rating: 3 };

/** 2.6.2: the pursuit modifiers. */
export const CHASE_MODIFIERS = {
  cantSee: -2,
  pursuerFlies: 3,
  pursuedFlies: -3,
  spotter: 1,
  halfHearted: -1,
  enraged: 1,
} as const;

/** 3.9.0 and 2.6.2: 2d6 plus Drive, Dex, and the vehicle's Speed (added to vehicle checks). */
export function chaseRoll(
  rng: Rng,
  drive: number | null,
  dex: number,
  speed: number,
  modifier = 0,
): number {
  return rollDie(rng, 6) + rollDie(rng, 6) + (drive ?? -1) + dex + speed + modifier;
}

/** 2.6.2: a pursuer catches up on a roll equal to or above the fleeing vehicle's pace. */
export function catchesUp(pursuit: number, pace: number): boolean {
  return pursuit >= pace;
}

/** 3.9.1: repair takes Fix-0 or Drive-1. */
export function canRepairVehicle(fix: number | null, drive: number | null): boolean {
  return fix !== null || (drive ?? -1) >= 1;
}

/** 3.9.1: a day's repair mends 1 HP, plus the technician's Fix and Drive. */
export function repairPerDay(fix: number | null, drive: number | null): number {
  return 1 + (fix ?? 0) + (drive ?? 0);
}

/** 3.9.1: $200 a hit point, or nothing for an Ace Driver or Roamer. */
export function repairCost(hp: number, scrounger: boolean): number {
  return scrounger ? 0 : hp * 200;
}

/**
 * Sam's call (Disabled): a vehicle at 0 HP is disabled, not totaled. A day's work with a Tool Rack
 * or workshop brings it to 1 HP; the rest mends at 3.9.1's rate.
 */
export const FIELD_FIX_HP = 1;
export function fieldFix(hp: number): number {
  return Math.max(hp, FIELD_FIX_HP);
}

/** Sam's call (Fuel): days of driving a full tank gives. */
export function tankDays(
  supplementaryTanks: boolean,
  fuel: { tankDays: number; supplementaryTankDays: number },
): number {
  return supplementaryTanks ? fuel.supplementaryTankDays : fuel.tankDays;
}
