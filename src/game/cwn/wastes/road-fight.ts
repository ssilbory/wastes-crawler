// Lining up a Chrome Wastes fight (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Road
// fights): the crew and their drones, in the rig when the foes ride; the foes, on foot or aboard
// their vehicles (vendor/cwn-srd/ 2.4.8).
import type {
  Machine,
  Npc,
  Operator,
  WastesEncounter,
  WastesRide,
  WastesWorld,
  Creature,
} from '../../../data/schemas/cwn/index.ts';
import type { Band } from '../../../rules/cwn/bands.ts';
import {
  guardCombatant,
  machineCombatant,
  npcCombatant,
  passengerCombatant,
} from '../combat/foes.ts';
import { droneCombatant, operatorCombatant } from '../combat/setup.ts';
import type { Combatant } from '../combat/types.ts';
import { board, vehicleCombatant } from '../combat/vehicles.ts';
import { operatorSheet } from '../sheet.ts';
import { vehicleStats } from '../vehicles.ts';
import { effortLeft, strainRoom, usesOf } from './magic.ts';
import { spiritsToFight } from './spirits.ts';
import { creatureGroup } from '../combat/creatures.ts';
import { possess } from '../combat/possession.ts';
import { ammo, onFoot, present, presentGuards } from './party.ts';
import { statLine } from './passengers.ts';
import { equipMagic } from './magic-gear.ts';
import { rigDesign, rigStats, type WastesContext } from './world.ts';

/** The rig's combatant id. */
export const RIG = 'rig';

/** How well someone drives: Drive, or -1 untrained, plus Dex (2.6.2). */
export const driveScore = (c: Combatant) => (c.skills.drive ?? -1) + c.dexModifier;

/**
 * The group being played and their working drones, with their bullets shared out. In the rig, if it runs,
 * the best driver at the wheel; the drones fly alongside.
 */
export function crewSide(
  ctx: WastesContext,
  w: WastesWorld,
  band: Band,
  inRig: boolean,
): Combatant[] {
  const combatants: Combatant[] = [];
  const ops: Combatant[] = [];
  const crew = present(w);
  const { bullets } = ammo(w);
  const share = Math.floor(bullets / crew.length);
  crew.forEach((o, i) => {
    const op = operatorCombatant(ctx.data, ctx.rules, o, band);
    op.spareRounds = share + (i === 0 ? bullets - share * crew.length : 0);
    op.frail = w.frail.some((f) => f.id === o.id);
    if (op.mage) {
      op.mage.dayEffort = effortLeft(ctx, w, o);
      op.mage.effort = op.mage.dayEffort;
    }
    op.strain = { taken: 0, room: strainRoom(ctx, w, o) };
    op.dayUses = usesOf(w, o.id);
    equipMagic(ctx, w, o, op);
    ops.push(op);
    combatants.push(op, ...spiritsToFight(ctx, w, op, o));
    operatorSheet(ctx.data, ctx.rules, o).drones.forEach((d, j) => {
      const drone =
        d.hp > 0
          ? droneCombatant(ctx.data, d, (o.drones[j] as Operator['drones'][number]).weapons, op, j)
          : null;
      if (drone) combatants.push(drone);
    });
  });
  if (inRig && w.rig.hp > 0) {
    const stats = rigStats(ctx, w);
    const rig = vehicleCombatant(
      ctx.data,
      stats,
      rigDesign(ctx, w).weapons,
      w.rig.hp,
      RIG,
      ctx.rules.vehicles.rig.name,
      'party',
    );
    rig.band = band;
    rig.model = rigDesign(ctx, w).model;
    board(
      rig,
      [...ops].sort((x, y) => driveScore(y) - driveScore(x)),
    );
    // Machine spirits ride inside the rig with their summoners (8g).
    for (const s of combatants.filter((c) => c.spirit))
      possess(s, ops.find((o) => o.id === s.spirit?.summoner) as Combatant);
    combatants.unshift(rig);
  }
  return combatants;
}

const seat = (w: WastesWorld, inRig: boolean) => (inRig && w.rig.hp > 0 ? RIG : null);

/** The guards with the group being played (combat/foes.ts), in the rig's seats if it's there. */
export const guardSide = (
  ctx: WastesContext,
  w: WastesWorld,
  band: Band,
  inRig: boolean,
): Combatant[] =>
  presentGuards(w).map((g) => ({
    ...guardCombatant(ctx.data, statLine(ctx, g), g, band),
    aboard: seat(w, inRig),
  }));

/**
 * The passengers who don't fight (combat/foes.ts), in the rig's seats if it's in the fight, else
 * with the crew.
 * They stay with a parked rig, out of a party's fights.
 */
export function passengerSide(
  ctx: WastesContext,
  w: WastesWorld,
  band: Band,
  inRig: boolean,
): Combatant[] {
  const riders = w.passengers.filter((p) => p.kind !== 'guard');
  return (onFoot(w) ? [] : riders).map((p) => ({
    ...passengerCombatant(ctx.data, statLine(ctx, p), p, band),
    aboard: seat(w, inRig),
  }));
}

/** One foe of a table line, numbered, with any spirits a foe summoner brings (8f3). */
export function foeAt(ctx: WastesContext, e: WastesEncounter, i: number, band: Band): Combatant[] {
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
  e: WastesEncounter,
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
