// An operator's drones (vendor/cwn-srd/ 3.8.0 to 3.8.4): a model with its fittings and mounted
// guns, what that comes to, and what's wrong with it.
import type { CwnData, Drone, DroneRules, FittingRule } from '../../data/schemas/cwn/index.ts';
import {
  autonomousAttackBonus,
  canPilot,
  fitsHardpoint,
  hardpointSize,
  pilotedAttackBonus,
  weaponSize,
  type WeaponSize,
} from '../../rules/cwn/drones.ts';
import { NO_DRONE_MODS, type DroneModEffects } from './mod-effects.ts';

export interface DroneLoadout {
  model: string;
  fittings: readonly string[];
  /** One firearm per hardpoint, by weapon id. */
  weapons: readonly string[];
}

export interface DroneStats {
  name: string;
  ac: number;
  hp: number;
  traumaTarget: number;
  /** Null for drones too big to carry. */
  encumbrance: number | null;
  move: Drone['move'] | null;
  fittingsUsed: number;
  fittingsMax: number;
  hardpoints: number;
  hardpointSize: WeaponSize;
  batteryHours: number;
  autonomousAttack: boolean;
  targetingLogic: boolean;
  /** Drone, fittings, and guns, in dollars. */
  cost: number;
  /** The fittings' and guns' share of the cost. */
  extrasCost: number;
  /** A mounted gun needs a Contact to buy. */
  restricted: boolean;
  /** A mod a week without upkeep: it can't fly (2.8.3). */
  grounded: boolean;
  problems: string[];
}

/** 3.8.0: an hour on a charge. */
export const BASE_BATTERY_HOURS = 1;

const ruleOf = (rules: DroneRules, id: string): FittingRule | undefined =>
  rules.fittings.find((f) => f.id === id);

/** How many of a fitting one drone takes; non-portable drones count as Encumbrance 6. */
function maxCopies(rule: FittingRule | undefined, enc: number | null): number {
  if (rule?.max === 'unlimited') return Infinity;
  if (rule?.max === 'per-two-enc') return Math.ceil((enc ?? 6) / 2);
  return rule?.max ?? 1;
}

/** A loadout's numbers, with its mods' effects (3.8.2) added to the model's. */
export function droneStats(
  data: CwnData,
  rules: DroneRules,
  loadout: DroneLoadout,
  mods: DroneModEffects = NO_DRONE_MODS,
): DroneStats {
  const drone = data.drones.find((d) => d.id === loadout.model);
  if (!drone) {
    return {
      name: loadout.model,
      ac: 0,
      hp: 0,
      traumaTarget: 0,
      encumbrance: null,
      move: null,
      fittingsUsed: 0,
      fittingsMax: 0,
      hardpoints: 0,
      hardpointSize: 'pistol',
      batteryHours: BASE_BATTERY_HOURS,
      autonomousAttack: false,
      targetingLogic: false,
      cost: 0,
      extrasCost: 0,
      restricted: false,
      grounded: false,
      problems: [`unknown drone ${loadout.model}`],
    };
  }
  const problems: string[] = [];
  const base = drone.encumbrance;
  const portable = base !== null;
  let ac = drone.ac + mods.ac;
  let hp = drone.hp + Math.ceil((drone.hp * mods.hpPercent) / 100);
  let enc = base;
  let hardpoints = drone.hardpoints + mods.hardpoints;
  const fittingsMax = drone.fittings + mods.fittings;
  let slots = 0;
  let batteryHours = BASE_BATTERY_HOURS;
  let autonomousAttack = false;
  let targetingLogic = false;
  let extrasCost = 0;
  const counts = new Map<string, number>();

  for (const id of loadout.fittings) {
    const fitting = data['drone-fittings'].find((f) => f.id === id);
    if (!fitting) {
      problems.push(`unknown fitting ${id}`);
      continue;
    }
    const rule = ruleOf(rules, id);
    const n = (counts.get(id) ?? 0) + 1;
    counts.set(id, n);
    if (n > maxCopies(rule, base)) problems.push(`${fitting.name} can't go on this drone again`);
    if (rule?.modes && !rule.modes.includes(drone.move.mode)) {
      problems.push(`${fitting.name} doesn't fit a ${drone.move.mode} drone`);
    }
    if (rule?.minEncumbrance !== undefined && base !== null && base < rule.minEncumbrance) {
      problems.push(`${fitting.name} needs a drone of Encumbrance ${rule.minEncumbrance} or more`);
    }
    if (rule?.maxEncumbrance !== undefined && (base === null || base > rule.maxEncumbrance)) {
      problems.push(`${fitting.name} needs a drone of Encumbrance ${rule.maxEncumbrance} or less`);
    }
    slots += rule?.slots ?? 1;
    extrasCost += Math.round((drone.cost * fitting.costPercent) / 100);
    if (portable || !rule?.portableOnly) {
      if (rule?.ac) ac = Math.max(ac, Math.min(rule.ac.max, ac + rule.ac.bonus));
      if (rule?.hpPercent) hp += Math.ceil((drone.hp * rule.hpPercent) / 100);
    }
    if (enc !== null) enc += rule?.encumbrance ?? 0;
    hardpoints += rule?.hardpoints ?? 0;
    batteryHours = Math.max(batteryHours, rule?.batteryHours ?? 0);
    autonomousAttack ||= rule?.autonomousAttack === true;
    targetingLogic ||= rule?.targetingLogic === true;
  }
  if (slots > fittingsMax) {
    problems.push(`${slots} fittings is more than the ${drone.name}'s ${fittingsMax}`);
  }

  const size = hardpointSize(base);
  let restricted = false;
  if (loadout.weapons.length > hardpoints) {
    problems.push(`the ${drone.name} has ${hardpoints} hardpoints`);
  }
  for (const id of loadout.weapons) {
    const weapon = data.weapons.find((w) => w.id === id);
    if (!weapon || weapon.category === 'melee' || weapon.cost === null) {
      problems.push(`${weapon?.name ?? id} can't be mounted on a drone`);
      continue;
    }
    if (!fitsHardpoint(weaponSize(weapon.category, weapon.encumbrance), size)) {
      problems.push(`the ${drone.name} only mounts ${size}-sized guns`);
    }
    extrasCost += weapon.cost;
    restricted ||= weapon.restricted;
  }

  return {
    name: drone.name,
    ac,
    hp,
    traumaTarget: drone.traumaTarget,
    encumbrance: enc,
    move: { ...drone.move, meters: Math.max(1, drone.move.meters + mods.move) },
    fittingsUsed: slots,
    fittingsMax,
    hardpoints,
    hardpointSize: size,
    batteryHours,
    autonomousAttack,
    targetingLogic,
    cost: drone.cost + extrasCost,
    extrasCost,
    restricted,
    grounded: mods.grounded,
    problems,
  };
}

export interface PilotInput {
  attackBonus: number;
  skills: Readonly<Record<string, number>>;
  intDexModifier: number;
  /** Has a Remote Control Unit, so needs no control board (3.8.4). */
  remoteControl: boolean;
  cranialJack: boolean;
}

/** How an operator flies a drone: whether they can, and its attack bonuses (3.8.4). */
export function pilotNumbers(
  stats: DroneStats,
  pilot: PilotInput,
): { canPilot: boolean; pilotedAttack: number | null; autonomousAttack: number | null } {
  const skill = pilot.skills.drive ?? null;
  if (!canPilot(skill)) return { canPilot: false, pilotedAttack: null, autonomousAttack: null };
  const drive = skill as number;
  const program = pilot.skills.program ?? null;
  return {
    canPilot: true,
    pilotedAttack: pilotedAttackBonus({
      attackBonus: pilot.attackBonus,
      drive,
      program,
      intDexModifier: pilot.intDexModifier,
      controlBoard: !pilot.remoteControl,
      cranialJack: pilot.cranialJack,
    }),
    autonomousAttack: stats.autonomousAttack
      ? autonomousAttackBonus(stats.targetingLogic, drive, program)
      : null,
  };
}
