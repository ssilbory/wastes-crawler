// What the screens say about raider camps (docs/rules-adaptation.md, Chrome Wastes: Raider camps):
// the leads a town sells, the drive back to the rig, and the stolen vehicles a garage will buy.
import type { Vehicle, WastesWorld } from '../data/schemas/cwn/index.ts';
import { rideNeeds } from '../game/cwn/crawl/raid-camp.ts';
import {
  defendersTold,
  hideoutState,
  leadPrice,
  leadProblem,
  leadsForSale,
  ridePrice,
  rideName,
  saleProblem,
} from '../game/cwn/wastes/hideouts.ts';
import type { WastesContext } from '../game/cwn/wastes/world.ts';
import { hexKey } from '../rules/hex.ts';
import { sentence } from './job-view.ts';
import { dollars } from './money-text.ts';

/** Fuel in tenths: what's needed rounds up and what's held down, so short never reads as enough. */
const tenths = (n: number, up: boolean): string =>
  ((up ? Math.ceil(n * 10 - 1e-6) : Math.floor(n * 10 + 1e-6)) / 10).toFixed(1);

/** The drive to the rig in the stolen vehicle: how far, and the fuel it takes and there is. */
export function driveLine(ctx: WastesContext, w: WastesWorld): string | null {
  const needs = rideNeeds(ctx, w);
  if (!needs) return null;
  const hexes = `${needs.hexes} hex${needs.hexes === 1 ? '' : 'es'}`;
  return `${hexes} to the rig: ${tenths(needs.need, true)} fuel of ${tenths(needs.have, false)}`;
}

export interface LeadRow {
  key: string;
  name: string;
  /** "The Chrome Jackals' camp · $100", or what came of it. */
  line: string;
  /** What the lead tells once bought: where, what's parked there, and about how many. */
  detail: string;
  /** Why it can't be bought now, as a sentence, or null. */
  problem: string | null;
}

/** The camp leads a town sells, each with what buying it tells. */
export function leadRows(ctx: WastesContext, w: WastesWorld): LeadRow[] {
  return leadsForSale(ctx, w).map((h) => {
    const known = w.leads.includes(h.id);
    const vehicle = rideName(ctx, { model: h.vehicle }).toLowerCase();
    const state = hideoutState(w, h).taken
      ? 'taken'
      : known
        ? 'known'
        : dollars(leadPrice(ctx, w, h));
    const why = leadProblem(ctx, w, h.id);
    return {
      key: h.id,
      name: h.name,
      line: `${h.name} · ${state}`,
      detail: known
        ? `At ${hexKey(h)}, with a ${vehicle} parked and about ${defendersTold(w, h)} holding it.`
        : 'The lead tells where the camp is, what it has parked, and about how many hold it.',
      problem: why && sentence(why),
    };
  });
}

export interface RideRow {
  key: string;
  index: number;
  name: string;
  /** "Car · $375". */
  line: string;
  /** Its hit points of the model's, and its fault. */
  detail: string;
  problem: string | null;
}

/** The stolen vehicles waiting at the rig, with what a garage pays for each. */
export function rideRows(ctx: WastesContext, w: WastesWorld): RideRow[] {
  return w.stash.vehicles.map((ride, index) => {
    const v = ctx.data.vehicles.find((x) => x.id === ride.model) as Vehicle;
    const name = rideName(ctx, ride);
    const why = saleProblem(ctx, w, index);
    return {
      key: `${index}`,
      index,
      name,
      line: `${name} · ${dollars(ridePrice(ctx, ride))}`,
      detail: `${ride.hp}/${v.hp} HP${ride.fault ? ', with a fault that burns double fuel' : ''}.`,
      problem: why && sentence(why),
    };
  });
}
