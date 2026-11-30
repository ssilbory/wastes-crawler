// Chrome Wastes drones, on the Cities Without Number SRD (vendor/cwn-srd/): 3.8.0 Drones (battery,
// range), 3.8.1 (hardpoint weapon sizes), 3.8.4 Drone Operation (control boards, Remote Control
// Units, attacks, skills, repair). Weapon sizes go by Encumbrance (docs/rules-adaptation.md).

/** 3.8.0: drones can be controlled securely to 1,000 meters, and at all to 8,000. */
export const SECURE_RANGE = 1000;
export const MAX_RANGE = 8000;
/** 3.8.4: a control board's penalty to the drone's hit rolls and skill checks without a cranial jack. */
export const CONTROL_BOARD_PENALTY = -2;
/** 3.8.4.1: an autonomous drone's usual hit bonus. */
export const AUTONOMOUS_HIT_BONUS = 2;

export type WeaponSize = 'pistol' | 'rifle' | 'heavy';

/** A gun's size for drone mounting: Encumbrance 1 is pistol-sized, 2 rifle-sized, more heavy. */
export function weaponSize(
  category: 'firearm' | 'melee' | 'heavy' | 'vehicle',
  encumbrance: number | null,
): WeaponSize {
  if (category === 'heavy' || category === 'vehicle') return 'heavy';
  return (encumbrance ?? 0) <= 1 ? 'pistol' : encumbrance === 2 ? 'rifle' : 'heavy';
}

/** 3.8.1: the biggest gun a drone's hardpoints take, by its base Encumbrance (null: not portable). */
export function hardpointSize(baseEncumbrance: number | null): WeaponSize {
  if (baseEncumbrance === null) return 'heavy';
  return baseEncumbrance <= 3 ? 'pistol' : 'rifle';
}

const ORDER: Record<WeaponSize, number> = { pistol: 0, rifle: 1, heavy: 2 };
export function fitsHardpoint(weapon: WeaponSize, hardpoint: WeaponSize): boolean {
  return ORDER[weapon] <= ORDER[hardpoint];
}

/** 3.8.4: Drive-0 at least is needed to operate drones effectively. */
export function canPilot(drive: number | null): boolean {
  return drive !== null;
}

/**
 * 3.8.4.1: a piloted drone attacks with the pilot's attack bonus, the better of Drive or Program,
 * and the better of Int or Dex, less 2 on a control board without a cranial jack.
 */
export function pilotedAttackBonus(input: {
  attackBonus: number;
  drive: number;
  program: number | null;
  intDexModifier: number;
  controlBoard: boolean;
  cranialJack: boolean;
}): number {
  const skill = Math.max(input.drive, input.program ?? -Infinity);
  const board = input.controlBoard && !input.cranialJack ? CONTROL_BOARD_PENALTY : 0;
  return input.attackBonus + skill + input.intDexModifier + board;
}

/** 3.8.3 Command Deck/Kill and Improved Targeting Logic: +2, plus the pilot's Drive or Program. */
export function autonomousAttackBonus(
  targetingLogic: boolean,
  drive: number,
  program: number | null,
): number {
  return AUTONOMOUS_HIT_BONUS + (targetingLogic ? Math.max(drive, program ?? -Infinity) : 0);
}

/** 3.8.4.1: a drone's skill checks use the pilot's skill, but never above their Drive. */
export function droneSkill(skill: number | null, drive: number): number | null {
  return skill === null ? null : Math.min(skill, drive);
}

/** 3.8.4: a Remote Control Unit commands one drone plus one per level of Drive. */
export function remoteControlCapacity(drive: number): number {
  return 1 + drive;
}

/** 3.8.0: an hour of charging per point of Encumbrance, six at most. */
export function chargeHours(encumbrance: number | null): number {
  return Math.min(6, encumbrance ?? 6);
}

/** 3.8.0: hacks and jamming past the secure range succeed automatically. */
export function controlSecure(distance: number): boolean {
  return distance <= SECURE_RANGE;
}

/** 3.8.4.3: spare parts cost a quarter of the drone's base cost. */
export function sparePartsCost(baseCost: number): number {
  return Math.round(baseCost * 0.25);
}

/** 3.8.4.3: repairing needs Fix-0 and a toolkit (a workshop for non-portable drones). */
export function canRepair(fix: number | null): boolean {
  return fix !== null;
}
