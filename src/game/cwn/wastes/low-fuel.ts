// Whether the vehicles carry the fuel to reach a pump (Sam's call, docs/rules-adaptation.md, Chrome
// Wastes: Fuel, Kept vehicles): the quickest drive on this map to the nearest settlement that sells
// fuel, for the rig and its driven kept vehicles, or a party's vehicle.
import type { WastesSite, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { hexKey } from '../../../rules/hex.ts';
import { stepsFrom, viewOf } from './map.ts';
import { driveFuel } from './convoy-fuel.ts';
import { paceOf } from './pace.ts';
import { travelling } from './party.ts';
import { siteAt } from './sites.ts';
import type { WastesContext } from './world.ts';

export interface PumpReach {
  site: WastesSite;
  /** Fuel units the drive there burns. */
  need: number;
  /** Fuel in the tanks and the jerrycans. */
  carried: number;
  /** Fuel the vehicles still lack, each tank first and then the jerrycans; 0 when they get there. */
  short: number;
}

/**
 * The settlement the crew has seen on this map selling fuel that the vehicles reach on the least
 * fuel, or null, as for a party on foot, even with foes at the parked rig. Uncharted settlements stay secret.
 */
export function nearestPump(ctx: WastesContext, w: WastesWorld): PumpReach | null {
  const view = viewOf(ctx.content, w.map);
  const steps = stepsFrom(view, w.position, paceOf(ctx, w));
  const seen = new Set(w.explored[w.map] ?? []);
  let best: { site: WastesSite; steps: number } | null = null;
  for (const s of view.map.sites) {
    const site = siteAt(ctx, w, s);
    const away = steps.get(hexKey(s));
    if (!site?.services.fuel || away === undefined || !seen.has(hexKey(s))) continue;
    if (!best || away < best.steps) best = { site, steps: away };
  }
  const fuel = best && driveFuel(ctx, travelling(w), best.steps);
  return best && fuel ? { site: best.site, ...fuel } : null;
}

/** The nearest pump, when the tanks and the jerrycans won't carry the vehicles there. */
export function lowFuel(ctx: WastesContext, w: WastesWorld): PumpReach | null {
  const pump = nearestPump(ctx, w);
  return pump && pump.short > 0 ? pump : null;
}
