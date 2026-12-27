// Lining up a Chrome Wastes fight (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Road
// fights): the foes, on foot or aboard their vehicles (vendor/cwn-srd/ 2.4.8); the crew's side is
// in party-side.ts.
import type {
  Machine,
  Npc,
  WastesEncounter,
  WastesRide,
  Creature,
} from '../../../data/schemas/cwn/index.ts';
import type { Band } from '../../../rules/cwn/bands.ts';
import { machineCombatant, npcCombatant } from '../combat/foes.ts';
import type { Combatant } from '../combat/types.ts';
import { board, vehicleCombatant } from '../combat/vehicles.ts';
import { vehicleStats } from '../vehicles.ts';
import { creatureGroup } from '../combat/creatures.ts';
import { possess } from '../combat/possession.ts';
import type { WastesContext } from './world.ts';

type Foe = Pick<WastesEncounter, 'kind' | 'id'>;

/** One foe of a table line, numbered, with any spirits a foe summoner brings (8f3). */
export function foeAt(ctx: WastesContext, e: Foe, i: number, band: Band): Combatant[] {
  if (e.kind === 'creature')
    return creatureGroup(
      ctx.data,
      ctx.rules,
      ctx.content.creatures.find((c) => c.id === e.id) as Creature,
      i,
      band,
    );
  return [
    e.kind === 'npc'
      ? npcCombatant(ctx.data, ctx.data.npcs.find((n) => n.id === e.id) as Npc, i, band)
      : machineCombatant(
          ctx.data,
          ctx.rules.drones,
          ctx.content.machines.find((m) => m.id === e.id) as Machine,
          i,
          band,
        ),
  ];
}

/** Foes on foot: people, creatures, or rogue machines, numbered from `from` so ids stay unique. */
export function footFoes(
  ctx: WastesContext,
  e: Foe,
  count: number,
  band: Band,
  from = 0,
): Combatant[] {
  return Array.from({ length: count }, (_, i) => foeAt(ctx, e, from + i, band)).flat();
}

/** Foes on the road: each vehicle with its crew aboard, the first at the wheel. */
export function riders(
  ctx: WastesContext,
  e: WastesEncounter,
  ride: WastesRide,
  count: number,
  band: Band,
  /** Where numbering starts, for several groups in one fight (a road skirmish). */
  from = { car: 0, foe: 0 },
): Combatant[] {
  const stats = vehicleStats(ctx.data, ctx.rules.vehicles, ride);
  return Array.from({ length: count }, (_, i) => {
    const v = from.car + i;
    const car = vehicleCombatant(
      ctx.data,
      stats,
      ride.weapons,
      stats.hp,
      `ride-${v}`,
      `${stats.name} ${v + 1}`,
      'enemy',
    );
    car.band = band;
    car.model = ride.model;
    // People, or (8g) creatures such as foe mages, at the wheel and the windows.
    const group = Array.from({ length: ride.crew }, (_, j) =>
      foeAt(ctx, e, from.foe + i * ride.crew + j, band),
    ).flat();
    const people = group.filter((c) => !c.spirit);
    board(car, people);
    // Their machine spirits ride inside with them.
    for (const s of group.filter((c) => c.spirit))
      possess(s, people.find((p) => p.id === s.spirit?.summoner) as Combatant);
    return [car, ...group];
  }).flat();
}
