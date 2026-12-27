// A practice fight on the Chrome Wastes page: chosen operators, with their drones, against SRD
// foes. Nothing from it is saved back to the operators (docs/rules-adaptation.md, Skirmish).
import type { CwnData, Npc, Operator } from '../../../data/schemas/cwn/index.ts';
import type { Band } from '../../../rules/cwn/bands.ts';
import type { Rng } from '../../../rules/rng.ts';
import type { ChromeRules } from '../evaluate.ts';
import { operatorSheet } from '../sheet.ts';
import { layGround } from './ground.ts';
import { startBattle } from './round.ts';
import { npcCombatant } from './foes.ts';
import { droneCombatant, operatorCombatant } from './setup.ts';
import type { Battle, Combatant } from './types.ts';

export interface FoeGroup {
  npc: string;
  count: number;
}

export function skirmishBattle(
  data: CwnData,
  rules: ChromeRules,
  operators: readonly Operator[],
  foes: readonly FoeGroup[],
  band: Band,
  rng: Rng,
): Battle {
  const combatants: Combatant[] = [];
  for (const o of operators) {
    const op = { ...operatorCombatant(data, rules, o, band), hp: o.maxHp };
    combatants.push(op);
    operatorSheet(data, rules, o).drones.forEach((d, i) => {
      const drone = droneCombatant(
        data,
        d,
        (o.drones[i] as Operator['drones'][number]).weapons,
        op,
        i,
      );
      if (drone) combatants.push(drone);
    });
  }
  let n = 0;
  for (const group of foes) {
    const npc = data.npcs.find((x) => x.id === group.npc) as Npc;
    for (let i = 0; i < group.count; i++) combatants.push(npcCombatant(data, npc, n++, band));
  }
  return layGround(startBattle(rng, combatants), rng, rules.grounds, 'street');
}
