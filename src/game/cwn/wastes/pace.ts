// How fast the group being played crosses the wastes (Sam's calls, docs/rules-adaptation.md, Chrome
// Wastes: Speed): the rig by whether it has the Offroad Package (3.9.2 in
// vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt), a party in a kept vehicle, or one on foot.
import type { WastesContent, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { loadoutOf } from './chassis.ts';
import { partyVehicle } from './party.ts';
import type { WastesContext } from './world.ts';

/** Whether these fittings take a vehicle through rough ground at full pace. */
export const givesOffroad = (ctx: WastesContext, fittings: readonly string[]): boolean =>
  ctx.rules.vehicles.fittings.some((f) => f.offroad && fittings.includes(f.id));

/**
 * Eighths of a day each kind of hex takes the group that travels: the party while the crew is
 * split, even with foes at the parked rig, else the rig, whose pace its kept vehicles keep.
 */
export function paceOf(ctx: WastesContext, w: WastesWorld): WastesContent['travel'] {
  const { travel } = ctx.content;
  if (w.away) {
    if (partyVehicle(w)) return travel;
    return { ...travel, roadSteps: travel.footSteps, offroadSteps: travel.footSteps };
  }
  return givesOffroad(ctx, loadoutOf(ctx, w).fittings)
    ? travel
    : { ...travel, offroadSteps: travel.unfittedOffroadSteps };
}
