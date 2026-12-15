// A saved operator's sheet: scores, modifiers, cyber, drones, and numbers worked out from what is
// stored.
import type { Attribute } from '../../data/schemas/index.ts';
import type { CwnData, Operator } from '../../data/schemas/cwn/index.ts';
import type { CwnScores } from '../../rules/cwn/core.ts';
import { applyLowestModifier, cyberState, type CyberState } from './cyber.ts';
import { droneStats, pilotNumbers, type DroneStats, type PilotInput } from './drones.ts';
import { finalModifiers } from './edges-foci.ts';
import {
  artBonuses,
  artDefense,
  artState,
  isGraced,
  mergeBonuses,
  type ArtState,
} from './graced.ts';
import type { ChromeRules } from './evaluate.ts';
import { armorModEffects, droneModEffects, workingCyber } from './mod-effects.ts';
import { operatorNumbers, type OperatorNumbers } from './numbers.ts';
import { raceCyber, raceRangedAc } from './race.ts';
import { vehicleStats, type VehicleStats } from './vehicles.ts';

export interface DroneSheet {
  stats: DroneStats;
  canPilot: boolean;
  pilotedAttack: number | null;
  autonomousAttack: number | null;
}

/** What flying drones takes from an operator: skills, attack bonus, Int or Dex, and cyber (3.8.4). */
export function pilotInputFor(o: {
  skills: Readonly<Record<string, number>>;
  attackBonus: number;
  modifiers: Record<Attribute, number>;
  cyberIds: readonly string[];
}): PilotInput {
  return {
    attackBonus: o.attackBonus,
    skills: o.skills,
    intDexModifier: Math.max(o.modifiers.int, o.modifiers.dex),
    remoteControl: o.cyberIds.includes('remote-control-unit'),
    cranialJack: o.cyberIds.includes('cranial-jack'),
  };
}

export function droneSheet(stats: DroneStats, pilot: PilotInput): DroneSheet {
  return { stats, ...pilotNumbers(stats, pilot) };
}

export interface OperatorSheetData {
  scores: CwnScores;
  modifiers: Record<Attribute, number>;
  cyber: CyberState;
  numbers: OperatorNumbers;
  drones: (DroneSheet & { hp: number; focusGear: boolean })[];
  vehicles: { stats: VehicleStats; hp: number; focusGear: boolean }[];
  /** A Graced's art points and which arts are lit (6.3.1, 6.3.2); null for everyone else. */
  arts: ArtState | null;
}

export function operatorSheet(data: CwnData, rules: ChromeRules, o: Operator): OperatorSheetData {
  const cyber = cyberState(
    data,
    rules.cyber,
    o.cyber,
    o.syndromes,
    o.scores,
    raceCyber(rules, o.background),
    rules.mods,
  );
  const arts = isGraced(o) ? artState(data, o, rules.mods) : null;
  const lit = arts?.lit ?? [];
  const skin = artDefense(lit, o.level);
  const modifiers = applyLowestModifier(
    finalModifiers(cyber.scores, mergeBonuses(o.modifierBonuses, artBonuses(rules, lit))),
    cyber.scores,
    cyber.lowestModifier,
  );
  const numbers = operatorNumbers(data, {
    level: o.level,
    modifiers,
    edges: o.edges,
    foci: o.foci,
    worn: o.worn,
    armorMods: armorModEffects(
      rules.mods,
      o.inventory.find((i) => i.kind === 'armor' && i.id === o.worn && i.serial === o.wornSerial)
        ?.mods,
    ),
    rangedAcBonus: raceRangedAc(rules, o.background),
    cyber: {
      baseAc: Math.max(cyber.baseAc ?? 0, skin.baseAc ?? 0) || null,
      traumaTarget: cyber.traumaTarget + skin.traumaTarget,
    },
  });
  const pilot = pilotInputFor({
    skills: o.skills,
    attackBonus: numbers.attackBonus,
    modifiers,
    cyberIds: workingCyber(o),
  });
  return {
    scores: cyber.scores,
    modifiers,
    cyber,
    numbers,
    drones: o.drones.map((d) => ({
      ...droneSheet(droneStats(data, rules.drones, d, droneModEffects(rules.mods, d.mods)), pilot),
      hp: d.hp,
      focusGear: d.focusGear,
    })),
    vehicles: o.vehicles.map((v) => ({
      stats: vehicleStats(data, rules.vehicles, v),
      hp: v.hp,
      focusGear: v.focusGear,
    })),
    arts,
  };
}
