import {
  loadCwnSrd,
  loadCyberRules,
  loadDroneRules,
  loadFightGrounds,
  loadFoeRoles,
  loadMagicRules,
  loadModRules,
  loadVehicleRules,
  withHouseMagic,
} from '../../../src/data/cwn.ts';
import type { ChromeRules } from '../../../src/game/cwn/evaluate.ts';
import { emptyOperatorChoices, type OperatorChoices } from '../../../src/game/cwn/choices.ts';

export const cwn = withHouseMagic(loadCwnSrd(), loadMagicRules());
export const rules: ChromeRules = {
  cyber: loadCyberRules(),
  drones: loadDroneRules(),
  vehicles: loadVehicleRules(),
  magic: loadMagicRules(),
  mods: loadModRules(),
  grounds: loadFightGrounds(),
  roles: loadFoeRoles(),
};

/** A finished operator: a Soldier with Hard To Kill, On Target, and Alert. */
export function soldier(patch: Partial<OperatorChoices> = {}): OperatorChoices {
  return {
    ...emptyOperatorChoices(),
    attributes: { kind: 'array', scores: { str: 14, dex: 12, con: 11, int: 10, wis: 9, cha: 7 } },
    // Learning 2 is Exert and 4 Notice; the free skill is Any Combat.
    background: { id: 'soldier', mode: 'pick', picks: [1, 3] },
    edges: ['hard-to-kill', 'on-target'],
    foci: ['alert'],
    skillPicks: { 'bg-free': 'shoot', 'edge-1-0': 'stab' },
    freeSkill: 'drive',
    gear: {
      bought: [
        { kind: 'armor', id: 'street-leathers', quantity: 1 },
        { kind: 'weapon', id: 'knife', quantity: 2 },
      ],
      freeItem: { kind: 'weapon', id: 'rifle' },
    },
    name: 'Rook',
    goal: 'Get a car',
    ...patch,
  };
}
