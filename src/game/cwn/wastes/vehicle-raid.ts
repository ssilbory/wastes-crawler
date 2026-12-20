// A vehicle raid: the crew drives onto a held camp's hex and fights the whole camp on the road
// (Sam's calls; vendor/cwn-srd/ 2.4.8 vehicle combat, 5.2.1 each wave's Morale).
import type { Hideout, WastesRide } from '../../../data/schemas/cwn/index.ts';
import type { Band } from '../../../rules/cwn/bands.ts';
import { driveAt, driveWaves } from '../../../rules/cwn/raids.ts';
import { findHideout } from '../crawl/hideout-site.ts';
import type { BattlePlan } from '../combat/waves.ts';
import { vehicleStats } from '../vehicles.ts';
import { footFoes, riders } from './road-fight.ts';
import type { WastesContext } from './world.ts';

/**
 * The camp's foes in waves, by its vehicle or its map's depth, and its world: its vehicle and the
 * first wave in round 1, the rest on foot; no runner.
 */
export function drivePlan(
  ctx: WastesContext,
  h: Hideout,
  pool: number,
  band: Band = 'close',
): BattlePlan {
  const ride: WastesRide = { model: h.vehicle, fittings: [], weapons: [], crew: 1 };
  const stats = vehicleStats(ctx.data, ctx.rules.vehicles, ride);
  const { map } = findHideout(ctx, h.id) as NonNullable<ReturnType<typeof findHideout>>;
  const world = ctx.content.magicMaps.includes(map.id) ? 'magic' : 'plain';
  const drive = driveAt(ctx.content.raids.drive, world, map.depth, h.vehicle);
  const { aboard, foot } = driveWaves(pool, stats.crew, drive);
  if (aboard === 0) return { waves: [] };
  const car = riders(ctx, h.foes, { ...ride, crew: aboard }, 1, band);
  (car[0] as (typeof car)[number]).name = stats.name;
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
