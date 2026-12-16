// One-button travel (Sam's call, docs/rules-adaptation.md, Chrome Wastes: Travel): the rig drives
// toward its destination hex by hex, camps when the day runs out, and stops for an encounter, low
// fuel, anything that blocks the road, or arrival. Each hex and night plays as it would by hand,
// a night with the last camp plan confirmed, else the suggested one (Camp).
import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { hexKey, type Hex } from '../../../rules/hex.ts';
import type { Rng } from '../../../rules/rng.ts';
import { planFor } from './camp-plan.ts';
import { camp, DAY_SPENT, driveTo } from './travel.ts';
import { addLog, rigDaily, type WastesContext } from './world.ts';

/** How many nights the crew will camp on one journey before it waits for the player. */
export const MAX_NIGHTS = 14;
export const LOW_FUEL = 'fuel is running low: refuel before travelling on';

const there = (w: WastesWorld, to: Hex) => hexKey(w.position) === hexKey(to);

/** The fuel the rig carries, tank and jerrycans. */
const fuelLeft = (w: WastesWorld) => w.rig.fuel + w.rig.spare;

/**
 * Travels to the hex: why it stopped short, or null on arrival or an encounter. Before setting out
 * again after a night, it stops if the fuel won't last another day's driving.
 */
export function travelTo(
  ctx: WastesContext,
  w: WastesWorld,
  to: Hex,
  rng: Rng,
  maxNights = MAX_NIGHTS,
  trail?: Hex[],
): string | null {
  const { away } = w;
  if (there(w, to)) return `the ${away ? 'party' : 'rig'} is already there`;
  for (let nights = 0; ; nights++) {
    const why = driveTo(ctx, w, to, rng, trail);
    if (why !== DAY_SPENT) return why;
    if (nights >= maxNights) return `still on the road after ${maxNights} nights: travel on`;
    // The day ran out on the open road, so nothing stands in the way of camping.
    camp(ctx, w, rng, planFor(ctx, w));
    if (w.over || w.encounter || w.away !== away) return null;
    if (!away && fuelLeft(w) < rigDaily(ctx, w)) {
      addLog(w, 'The rig stops: the fuel won’t last another day’s driving.');
      return LOW_FUEL;
    }
  }
}
