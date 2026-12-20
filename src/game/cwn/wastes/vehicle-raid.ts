// A vehicle raid (docs/rules-adaptation.md, Vehicle raids): the crew drives onto a held camp's hex
// and fights the whole camp on the road (vendor/cwn-srd/ 2.4.8 vehicle combat, 5.2.1 each wave's
// Morale).
import type { Hideout, WastesRide, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import type { Band } from '../../../rules/cwn/bands.ts';
import { driveAt, driveWaves } from '../../../rules/cwn/raids.ts';
import type { Rng } from '../../../rules/rng.ts';
import { takeLoot } from '../crawl/act.ts';
import { findHideout } from '../crawl/hideout-site.ts';
import { award } from '../crawl/ladder.ts';
import { isUp } from '../combat/harm.ts';
import { startBattle } from '../combat/round.ts';
import type { Battle } from '../combat/types.ts';
import type { BattlePlan } from '../combat/waves.ts';
import { vehicleStats } from '../vehicles.ts';
import { campName, hideoutState, rideName } from './hideouts.ts';
import { encounterKey, noteBeaten } from './known-foes.ts';
import { crewSide, guardSide, passengerSide } from './party-side.ts';
import { footFoes, riders } from './road-fight.ts';
import { salvage, spoils } from './spoils.ts';
import { addLog, type WastesContext } from './world.ts';

/**
 * The camp's foes in waves, by its vehicle or its map's depth, and its world: its vehicle, if a
 * runner didn't drive it off, and the first wave in round 1, the rest on foot; no runner.
 */
export function drivePlan(
  ctx: WastesContext,
  h: Hideout,
  pool: number,
  band: Band = 'close',
  parked = true,
): BattlePlan {
  const ride: WastesRide = { model: h.vehicle, fittings: [], weapons: [], crew: 1 };
  const stats = vehicleStats(ctx.data, ctx.rules.vehicles, ride);
  const { map } = findHideout(ctx, h.id) as NonNullable<ReturnType<typeof findHideout>>;
  const world = ctx.content.magicMaps.includes(map.id) ? 'magic' : 'plain';
  const drive = driveAt(ctx.content.raids.drive, world, map.depth, h.vehicle);
  const { aboard, foot } = driveWaves(pool, parked ? stats.crew : 0, drive);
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
  const parked = !hideoutState(w, h).ran;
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

/**
 * What a vehicle raid leaves the camp: its defenders beaten or fled are gone for good. Won, it
 * is taken: the beaten foes' spoils, the camp's loot and experience as a raid on foot pays, and
 * the crew on its hex; its vehicle is wrecked. Lost or fled, it still holds unless none is left.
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
  const gone = b.combatants.filter(
    (c) => c.side === 'enemy' && c.kind !== 'vehicle' && !c.spirit && !isUp(c),
  ).length;
  const left = Math.max(0, state.defendersLeft - gone);
  // With no defender left the camp falls, even to a crew that drove off or was beaten.
  w.hideouts = {
    ...w.hideouts,
    [h.id]: { ...state, defendersLeft: left, taken: won || left === 0 },
  };
  if (!won) {
    if (left === 0) addLog(w, `${h.name} falls: none of its defenders is left.`);
    else if (b.escaped) addLog(w, `${h.name} still holds.`);
    return;
  }
  noteBeaten(w, [encounterKey(h.foes)]);
  spoils(ctx, w, b, h.foes, rng);
  salvage(ctx, w, b, rng);
  w.position = { col: h.col, row: h.row };
  const vehicle = rideName(ctx, { model: h.vehicle }).toLowerCase();
  const wreck = state.ran ? '' : `; its ${vehicle} is a wreck`;
  addLog(w, `${h.name} is the ${w.away ? 'party' : 'crew'}’s${wreck}.`);
  takeLoot(ctx, w, rng, h.loot);
  award(ctx, w, ctx.content.raids.xp, rng, `taking ${campName(h)}`);
}
