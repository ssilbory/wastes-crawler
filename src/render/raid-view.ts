// Raider camps in words: leads, the drive to the rig, and driving in (rules-adaptation.md).
import type { Hideout, WastesWorld } from '../data/schemas/cwn/index.ts';
import { campsInReach, driveInProblem } from '../game/cwn/wastes/drive-in.ts';
import { walking } from '../game/cwn/wastes/party.ts';
import { fightVehicles } from './fleet-view.ts';
import { rideNeeds } from '../game/cwn/wastes/ride-home.ts';
import { raidedCamp } from '../game/cwn/wastes/meetings.ts';
import {
  campName,
  defendersTold,
  hideoutState,
  leadPrice,
  leadProblem,
  leadsForSale,
  rideName,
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
  if (!needs.path) return 'No way to the rig keeps clear of the camps.';
  const n = needs.path.length;
  const hexes = `${n} hex${n === 1 ? '' : 'es'}`;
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

/** What's parked at a camp: its vehicle, or none if a runner drove it off. */
const parkedAt = (ctx: WastesContext, w: WastesWorld, h: Hideout): string =>
  hideoutState(w, h).ran
    ? 'with its vehicle driven off'
    : `with a ${rideName(ctx, { model: h.vehicle }).toLowerCase()} parked`;

/** The camp leads a town sells, each with what buying it tells. */
export function leadRows(ctx: WastesContext, w: WastesWorld): LeadRow[] {
  return leadsForSale(ctx, w).map((h) => {
    const known = w.leads.includes(h.id);
    const { taken } = hideoutState(w, h);
    const state = taken ? 'taken' : known ? 'known' : dollars(leadPrice(ctx, w, h));
    const why = leadProblem(ctx, w, h.id);
    return {
      key: h.id,
      name: h.name,
      line: `${h.name} · ${state}`,
      detail: known
        ? `At ${hexKey(h)}, ${parkedAt(ctx, w, h)} and about ${defendersTold(w, h)} holding it.`
        : 'The lead tells where the camp is, what it has parked, and about how many hold it.',
      problem: why && sentence(why),
    };
  });
}

/** What a camp driven into does, on the encounter card, or null for a meeting on the road. */
export function raidDo(ctx: WastesContext, w: WastesWorld): string | null {
  const camp = w.encounter && raidedCamp(ctx, w.encounter);
  if (!camp) return null;
  const vehicle = rideName(ctx, { model: camp.vehicle }).toLowerCase();
  const first = hideoutState(w, camp).ran ? '' : `, the first in their ${vehicle}`;
  return `hold ${campName(camp)}, and come at the ${w.away ? 'party' : 'rig'} in waves${first}.`;
}

export interface DriveInRow {
  key: string;
  name: string;
  /** Where it is, what's parked there, and about how many hold it. */
  detail: string;
  /** Which of the crew's vehicles go in, or null for a party on foot. */
  who: string | null;
  /** Why the crew can't drive in now, as a sentence, or null. */
  problem: string | null;
}

/** The held camps the crew can drive into from here, each with why it can't now. */
export function driveInRows(ctx: WastesContext, w: WastesWorld): DriveInRow[] {
  return campsInReach(ctx, w).map((h) => {
    const why = driveInProblem(ctx, w, h.id);
    return {
      key: h.id,
      name: h.name,
      detail: `At ${hexKey(h)}, ${parkedAt(ctx, w, h)} and about ${defendersTold(w, h)} holding it.`,
      who: walking(w) ? null : (fightVehicles(ctx, w) ?? 'The rig goes in alone.'),
      problem: why && sentence(why),
    };
  });
}
