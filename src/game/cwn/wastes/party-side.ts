// The crew's side of a Chrome Wastes fight (Sam's calls, docs/rules-adaptation.md, Chrome Wastes:
// Road fights, Kept vehicles): the group being played, their drones, guards, and passengers, in the
// rig and the kept vehicles that are there when they ride (vendor/cwn-srd/ 2.4.8).
import type { FleetVehicle, Operator, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import type { Band } from '../../../rules/cwn/bands.ts';
import { guardCombatant, passengerCombatant } from '../combat/foes.ts';
import { droneCombatant, operatorCombatant } from '../combat/setup.ts';
import type { Combatant } from '../combat/types.ts';
import { board, vehicleCombatant } from '../combat/vehicles.ts';
import { possess } from '../combat/possession.ts';
import { operatorSheet } from '../sheet.ts';
import { brokenDownOf } from './chassis.ts';
import { driven, fleetId, fleetName, fleetStats, rigFleet, rigHands } from './fleet.ts';
import { effortLeft, strainRoom, usesOf } from './magic.ts';
import { equipMagic } from './magic-gear.ts';
import { ammo, onFoot, partyVehicle, present, presentGuards } from './party.ts';
import { statLine } from './passengers.ts';
import { spiritsToFight } from './spirits.ts';
import { rigDesign, rigStats, type WastesContext } from './world.ts';

/** The rig's combatant id. */
export const RIG = 'rig';

/** How well someone drives: Drive, or -1 untrained, plus Dex (2.6.2). */
export const driveScore = (c: Combatant) => (c.skills.drive ?? -1) + c.dexModifier;

type Fighters = Pick<WastesWorld, 'away' | 'encounter' | 'fleet' | 'rig'>;

/** The kept vehicles in a fight with the group being played, when it rides and they run. */
export function fleetInFight(w: Fighters & Pick<WastesWorld, 'crew'>): FleetVehicle[] {
  if (onFoot(w)) {
    const v = partyVehicle(w);
    return v && v.hp > 0 && !brokenDownOf(v) ? [v] : [];
  }
  const here = new Set(present(w).map((o) => o.id));
  return rigFleet(w).filter((v) => v.hp > 0 && driven(v) && here.has(v.driver as string));
}

/** Whether the rig is in a fight with the group being played: running, with someone at its wheel. */
export const rigFights = (w: Fighters & Pick<WastesWorld, 'crew'>): boolean =>
  !onFoot(w) && w.rig.hp > 0 && rigHands(w).length > 0;

/** Whether the group being played has a working vehicle to ride. */
export const groupRides = (w: Fighters & Pick<WastesWorld, 'crew'>): boolean =>
  fleetInFight(w).length > 0 || rigFights(w);

/** Where the guards and passengers ride: the rig, the party's vehicle, or on foot. */
function seat(w: WastesWorld, mounted: boolean): string | null {
  if (!mounted) return null;
  if (onFoot(w)) {
    const v = fleetInFight(w)[0];
    return v ? fleetId(v) : null;
  }
  return rigFights(w) ? RIG : null;
}

/** A kept vehicle as a combatant, named for its model, with its guns and working mods. */
function fleetCombatant(
  ctx: WastesContext,
  w: WastesWorld,
  v: FleetVehicle,
  band: Band,
): Combatant {
  const car = vehicleCombatant(
    ctx.data,
    fleetStats(ctx, w, v),
    v.weapons,
    v.hp,
    fleetId(v),
    fleetName(ctx, v),
    'party',
  );
  car.band = band;
  car.model = v.model;
  return car;
}

/** The rig, with the stock rig's name and the crew's design. */
function rigCombatant(ctx: WastesContext, w: WastesWorld, band: Band): Combatant {
  const rig = vehicleCombatant(
    ctx.data,
    rigStats(ctx, w),
    rigDesign(ctx, w).weapons,
    w.rig.hp,
    RIG,
    ctx.rules.vehicles.rig.name,
    'party',
  );
  rig.band = band;
  rig.model = rigDesign(ctx, w).model;
  return rig;
}

/**
 * Puts the operators in the vehicles: each kept vehicle's driver and riders in it, the driver at
 * the wheel, and the rest in the rig, the best driver at its wheel; with no one left for it, the
 * rig sits out. A party out in a kept vehicle all ride in it, its driver at the wheel. Those with
 * no running vehicle fight on foot.
 */
function boardAll(ctx: WastesContext, w: WastesWorld, band: Band, ops: Combatant[]): Combatant[] {
  const byScore = (list: Combatant[]) => [...list].sort((x, y) => driveScore(y) - driveScore(x));
  const vehicles: Combatant[] = [];
  let left = ops;
  for (const v of fleetInFight(w)) {
    const car = fleetCombatant(ctx, w, v, band);
    const driver = left.find((o) => o.id === v.driver);
    const seats = onFoot(w) ? left : left.filter((o) => v.riders.includes(o.id));
    const aboard = driver
      ? [driver, ...byScore(seats.filter((o) => o !== driver))]
      : byScore(seats);
    board(car, aboard);
    left = left.filter((o) => !aboard.includes(o));
    vehicles.push(car);
  }
  if (rigFights(w)) {
    const rig = rigCombatant(ctx, w, band);
    board(rig, byScore(left));
    vehicles.unshift(rig);
  }
  return vehicles;
}

/**
 * The group being played and their working drones, with their bullets shared out. Mounted, they
 * ride in the vehicles that run (boardAll); the drones fly alongside.
 */
export function crewSide(
  ctx: WastesContext,
  w: WastesWorld,
  band: Band,
  mounted: boolean,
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
  if (!mounted) return combatants;
  const vehicles = boardAll(ctx, w, band, ops);
  // Machine spirits ride inside with their summoners (8g).
  for (const s of combatants.filter((c) => c.spirit))
    possess(s, ops.find((o) => o.id === s.spirit?.summoner) as Combatant);
  return [...vehicles, ...combatants];
}

/** The guards with the group being played (combat/foes.ts), in the rig's seats if it's there. */
export const guardSide = (
  ctx: WastesContext,
  w: WastesWorld,
  band: Band,
  mounted: boolean,
): Combatant[] =>
  presentGuards(w).map((g) => ({
    ...guardCombatant(ctx.data, statLine(ctx, g), g, band),
    aboard: seat(w, mounted),
  }));

/**
 * The passengers who don't fight (combat/foes.ts), in the rig's seats if it's in the fight, else
 * with the crew. They stay with a parked rig, out of a party's fights.
 */
export function passengerSide(
  ctx: WastesContext,
  w: WastesWorld,
  band: Band,
  mounted: boolean,
): Combatant[] {
  const riders = w.passengers.filter((p) => p.kind !== 'guard');
  return (onFoot(w) ? [] : riders).map((p) => ({
    ...passengerCombatant(ctx.data, statLine(ctx, p), p, band),
    aboard: seat(w, mounted),
  }));
}
