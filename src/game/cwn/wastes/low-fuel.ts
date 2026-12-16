// Whether the rig carries the fuel to reach a pump (Sam's call, docs/rules-adaptation.md, Chrome
// Wastes: Fuel): the quickest drive on this map to the nearest settlement that sells fuel.
import type { WastesSite, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { fuelForSteps } from '../../../rules/cwn/wastes.ts';
import { hexKey } from '../../../rules/hex.ts';
import { stepsFrom, viewOf } from './map.ts';
import { onFoot } from './party.ts';
import { siteAt } from './sites.ts';
import { rigDaily, type WastesContext } from './world.ts';

export interface PumpReach {
  site: WastesSite;
  /** Fuel units the drive there burns. */
  need: number;
  /** Fuel in the tank and the jerrycans. */
  carried: number;
}

/**
 * The settlement the crew has seen on this map selling fuel that the rig reaches on the least fuel,
 * or null. Uncharted settlements stay secret.
 */
export function nearestPump(ctx: WastesContext, w: WastesWorld): PumpReach | null {
  const view = viewOf(ctx.content, w.map);
  const travel = ctx.content.travel;
  const steps = stepsFrom(view, w.position, travel);
  const seen = new Set(w.explored[w.map] ?? []);
  let best: { site: WastesSite; steps: number } | null = null;
  for (const s of view.map.sites) {
    const site = siteAt(ctx, w, s);
    const away = steps.get(hexKey(s));
    if (!site?.services.fuel || away === undefined || !seen.has(hexKey(s))) continue;
    if (!best || away < best.steps) best = { site, steps: away };
  }
  if (!best) return null;
  const need = fuelForSteps(rigDaily(ctx, w), best.steps, travel.stepsPerDay);
  return { site: best.site, need, carried: w.rig.fuel + w.rig.spare };
}

/** The nearest pump, when the tank and the jerrycans won't carry the rig there; never on foot. */
export function lowFuel(ctx: WastesContext, w: WastesWorld): PumpReach | null {
  if (onFoot(w)) return null;
  const pump = nearestPump(ctx, w);
  return pump && pump.carried + 1e-9 < pump.need ? pump : null;
}
