// A vehicle raid (docs/rules-adaptation.md, Vehicle raids): the crew drives onto a held camp's hex
// and fights those who come out on the road (vendor/cwn-srd/ 2.4.8 vehicle combat, 5.2.1 each
// wave's Morale).
import type { Hideout, WastesRide, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import type { Band } from '../../../rules/cwn/bands.ts';
import { driveWaves } from '../../../rules/cwn/raids.ts';
import type { Rng } from '../../../rules/rng.ts';
import { takeLoot } from '../crawl/act.ts';
import { award } from '../crawl/ladder.ts';
import { handOver } from '../crawl/raid-fight.ts';
import { isUp } from '../combat/harm.ts';
import { startBattle } from '../combat/round.ts';
import type { Battle, Combatant } from '../combat/types.ts';
import type { BattlePlan } from '../combat/waves.ts';
import { vehicleStats } from '../vehicles.ts';
import { addRide } from './fleet.ts';
import { campName, driveOf, hideoutState, rideWord, vehicleLeft } from './hideouts.ts';
import { encounterKey, noteBeaten } from './known-foes.ts';
import { encounterLine } from './meetings.ts';
import { crewSide, guardSide, passengerSide } from './party-side.ts';
import { footFoes, riders } from './road-fight.ts';
import { salvage, spoils } from './spoils.ts';
import { addLog, explore, type WastesContext } from './world.ts';

/**
 * The `pool` who come out in waves, by the camp's numbers: its vehicle, if it's still parked, and
 * the first wave in round 1, the rest on foot; no runner.
 */
export function drivePlan(
  ctx: WastesContext,
  h: Hideout,
  pool: number,
  band: Band = 'close',
  parked = true,
): BattlePlan & Required<Pick<BattlePlan, 'waves'>> {
  const ride: WastesRide = { model: h.vehicle, fittings: [], weapons: [], crew: 1 };
  const stats = vehicleStats(ctx.data, ctx.rules.vehicles, ride);
  const { aboard, foot } = driveWaves(pool, parked ? stats.crew : 0, driveOf(ctx, h));
  if (pool === 0) return { waves: [] };
  const car = aboard > 0 ? riders(ctx, h.foes, { ...ride, crew: aboard }, 1, band) : [];
  if (car[0]) car[0].name = stats.name;
  let from = aboard;
  const later = foot.map(({ round, count }) => {
    const combatants = footFoes(ctx, h.foes, count, band, from);
    from += count;
    return { round, combatants };
  });
  const opening = later.filter((w) => w.round === 1).flatMap((w) => w.combatants);
  return {
    waves: [{ round: 1, combatants: [...car, ...opening] }, ...later.filter((w) => w.round > 1)],
  };
}

/** The road fight with a camp driven into: its vehicle and defenders in waves, close. */
export function beginVehicleRaid(ctx: WastesContext, w: WastesWorld, rng: Rng, h: Hideout): Battle {
  const enc = w.encounter as NonNullable<WastesWorld['encounter']>;
  const parked = vehicleLeft(hideoutState(w, h));
  const b = startBattle(
    rng,
    [
      ...crewSide(ctx, w, 'close', true),
      ...guardSide(ctx, w, 'close', true),
      ...passengerSide(ctx, w, 'close', true),
    ],
    // With no vehicle left to them, the side on foot goes first, as on the road (changes 2.4.2).
    parked ? undefined : 'enemy',
    undefined,
    drivePlan(ctx, h, enc.count, 'close', parked),
  );
  b.access = { ...w.access };
  return b;
}

/** A vehicle won with the camp joins the kept vehicles, or the party tows it to the rig. */
function bringRide(ctx: WastesContext, w: WastesWorld, rng: Rng, h: Hideout, car: Combatant): void {
  const ride = handOver(ctx, w, rng, h.vehicle, car.hp);
  if (w.away) w.away.ride = ride;
  else addRide(w, ride);
}

/**
 * What a vehicle raid leaves the camp: its defenders beaten or fled are gone for good, and so is a
 * wrecked vehicle. Won, any who stayed back run and it is taken: the beaten foes' spoils, the
 * camp's loot and experience, and its vehicle if it still runs, as a raid on foot pays (Stolen
 * vehicles), and the crew on its hex. Lost or fled, it still holds unless none is left.
 */
export function endVehicleRaid(
  ctx: WastesContext,
  w: WastesWorld,
  b: Battle,
  h: Hideout,
  won: boolean,
  rng: Rng,
): void {
  const state = hideoutState(w, h);
  // The line that fought, before the camp loses its vehicle.
  const line = encounterLine(ctx, w, { entry: 0, raid: h.id });
  const gone = b.combatants.filter(
    (c) => c.side === 'enemy' && c.kind !== 'vehicle' && !c.spirit && !isUp(c),
  ).length;
  const left = Math.max(0, state.defendersLeft - gone);
  const car = b.combatants.find((c) => c.side === 'enemy' && c.kind === 'vehicle');
  const wrecked = car?.status === 'destroyed';
  const gotAway = car?.status === 'fled';
  // With no defender left the camp falls, even to a crew that drove off or was beaten.
  w.hideouts = {
    ...w.hideouts,
    [h.id]: {
      ...state,
      defendersLeft: won ? 0 : left,
      taken: won || left === 0,
      ...(won && gotAway && { ran: true }),
      ...(wrecked && { wrecked: true as const }),
    },
  };
  const its = `its ${rideWord(ctx, { model: h.vehicle })}`;
  if (!won) {
    if (left === 0) addLog(w, `${h.name} falls: none of its defenders is left.`);
    else if (b.escaped) addLog(w, `${h.name} still holds${wrecked ? `, ${its} wrecked` : ''}.`);
    return;
  }
  noteBeaten(w, [encounterKey(h.foes)]);
  // A wreck's tank is siphoned as any foe vehicle's is (Fuel); one the crew takes keeps its fuel.
  const taken = car && isUp(car) ? car : null;
  spoils(ctx, w, { ...b, combatants: b.combatants.filter((c) => c !== taken) }, line, rng);
  salvage(ctx, w, b, rng);
  w.position = { col: h.col, row: h.row };
  explore(w, ctx);
  if (left > 0) addLog(w, 'The rest of the defenders run.');
  const fate = wrecked ? `; ${its} is a wreck` : gotAway ? `; ${its} got away` : '';
  addLog(w, `${h.name} is the ${w.away ? 'party' : 'crew'}’s${fate}.`);
  takeLoot(ctx, w, rng, h.loot);
  award(ctx, w, ctx.content.raids.xp, rng, `taking ${campName(h)}`);
  if (taken) bringRide(ctx, w, rng, h, taken);
}
