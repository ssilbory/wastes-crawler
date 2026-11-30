// An operator's sheet numbers, worked out from what is saved, on the CWN SRD (vendor/cwn-srd/):
// 1.6.2 Focus Gear Budgets, 1.7.1 to 1.7.3, 2.4.6.3 Trauma Target, 3.3.1 armor.
import type { Attribute } from '../../data/schemas/index.ts';
import type { CwnData } from '../../data/schemas/cwn/index.ts';
import { cwnSaveTarget, type CwnSave } from '../../rules/cwn/core.ts';
import { cwnAttackBonus, cwnTraumaTarget } from '../../rules/cwn/operator.ts';

export interface NumbersInput {
  level: number;
  modifiers: Record<Attribute, number>;
  edges: readonly string[];
  foci: readonly { id: string; level: number }[];
  worn: string | null;
  /** Dermal Armor's base AC and cyber Trauma Target bonuses (3.6.7). */
  cyber: { baseAc: number | null; traumaTarget: number };
  /** A goblin's Small Target (8f1). */
  rangedAcBonus?: number;
}

export interface OperatorNumbers {
  attackBonus: number;
  saves: Record<CwnSave, number>;
  rangedAc: number;
  meleeAc: number;
  soak: number;
  traumaTarget: number;
  /** 1.6.2's budgets, for Ace Driver or Roamer (vehicles) and Drone Pilot (drones). */
  vehicleBudget: number;
  droneBudget: number;
}

/** 3.3.0: an unarmored operator's AC, in ordinary clothing. */
export const UNARMORED_AC = 10;

export function operatorNumbers(data: CwnData, input: NumbersInput): OperatorNumbers {
  const armor = data.armor.find((a) => a.id === input.worn);
  const dex = input.modifiers.dex;
  const has = (id: string) => input.foci.some((f) => f.id === id);
  const budget = data['gear-budgets'].find((b) => b.level === input.level);
  return {
    attackBonus: cwnAttackBonus(input.level, input.edges.includes('on-target')),
    saves: {
      physical: cwnSaveTarget(input.level, input.modifiers, 'physical'),
      evasion: cwnSaveTarget(input.level, input.modifiers, 'evasion'),
      mental: cwnSaveTarget(input.level, input.modifiers, 'mental'),
      luck: cwnSaveTarget(input.level, input.modifiers, 'luck'),
    },
    rangedAc:
      Math.max(armor?.rangedAc ?? UNARMORED_AC, input.cyber.baseAc ?? 0) +
      dex +
      (input.rangedAcBonus ?? 0),
    meleeAc: Math.max(armor?.meleeAc ?? UNARMORED_AC, input.cyber.baseAc ?? 0) + dex,
    soak: armor?.soak ?? 0,
    traumaTarget:
      cwnTraumaTarget(input.edges.includes('hard-to-kill'), armor?.traumaTargetModifier ?? 0) +
      input.cyber.traumaTarget,
    vehicleBudget: has('ace-driver') || has('roamer') ? (budget?.vehicle ?? 0) : 0,
    droneBudget: has('drone-pilot') ? (budget?.drone ?? 0) : 0,
  };
}
