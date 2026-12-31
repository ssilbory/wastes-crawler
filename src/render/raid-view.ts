// Raider camps in words: leads, the drive to the rig, and driving in (rules-adaptation.md).
import type { Hideout, WastesWorld } from '../data/schemas/cwn/index.ts';
import { campsInReach, driveInCost, driveInProblem } from '../game/cwn/wastes/drive-in.ts';
import { midSentence } from '../game/cwn/wastes/chassis.ts';
import { rigFights } from '../game/cwn/wastes/party-side.ts';
import { fightVehicles } from './fleet-view.ts';
import { rideNeeds } from '../game/cwn/wastes/ride-home.ts';
import { raidedCamp } from '../game/cwn/wastes/meetings.ts';
import { drivePlan, heavyCarried } from '../game/cwn/wastes/vehicle-raid.ts';
import {
  campName,
  comingOut,
  comingTold,
  defendersTold,
  hideoutState,
  leadPrice,
  leadProblem,
  leadsForSale,
  rideWord,
  vehicleLeft,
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

/** What's parked at a camp: its vehicle, or what became of it. */
function parkedAt(ctx: WastesContext, w: WastesWorld, h: Hideout): string {
  const state = hideoutState(w, h);
  if (state.wrecked) return 'with its vehicle wrecked';
  if (state.ran) return 'with its vehicle driven off';
  const vehicle = rideWord(ctx, { model: h.vehicle });
  return `with ${/^[aeiou]/i.test(vehicle) ? 'an' : 'a'} ${vehicle} parked`;
}

/** A known camp: where it is, its vehicle, and about how many hold it, or that it has fallen. */
function campDetail(ctx: WastesContext, w: WastesWorld, h: Hideout): string {
  const at = `At ${hexKey(h)}`;
  if (hideoutState(w, h).taken) return `${at}. The camp has fallen.`;
  return `${at}, ${parkedAt(ctx, w, h)} and about ${defendersTold(w, h)} holding it.`;
}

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
        ? campDetail(ctx, w, h)
        : 'The lead tells where the camp is, what it has parked, and about how many hold it.',
      problem: why && sentence(why),
    };
  });
}

/** " Two of them carry anti-materiel rifles, which punch through a vehicle’s armor.", or nothing. */
function heavyLine(ctx: WastesContext, w: WastesWorld, h: Hideout, pool: number): string {
  const heavy = heavyCarried(ctx, h, pool, vehicleLeft(hideoutState(w, h)));
  if (!heavy) return '';
  const gun = midSentence(heavy.weapon.name);
  const carry =
    heavy.count === 1
      ? `One of them carries ${/^[aeiou]/.test(gun) ? 'an' : 'a'} ${gun}, which punches`
      : `${heavy.count === 2 ? 'Two' : heavy.count} of them carry ${gun}s, which punch`;
  return ` ${carry} through a vehicle’s armor.`;
}

/** What a camp driven into does, on the encounter card, or null for a meeting on the road. */
export function raidDo(ctx: WastesContext, w: WastesWorld): string | null {
  const enc = w.encounter;
  const camp = enc && raidedCamp(ctx, enc);
  if (!camp) return null;
  const vehicle = rideWord(ctx, { model: camp.vehicle });
  const parked = vehicleLeft(hideoutState(w, camp));
  const first = parked ? `, the first of them in their ${vehicle}` : '';
  const { waves } = drivePlan(ctx, camp, enc.count, 'close', parked);
  const how = waves.length > 1 ? 'in waves' : 'all at once';
  const heavy = heavyLine(ctx, w, camp, enc.count);
  return `come at the ${w.away ? 'party' : 'rig'} from ${campName(camp)} ${how}${first}.${heavy}`;
}

export interface DriveInRow {
  key: string;
  name: string;
  /** Where it is, what's parked there, about how many hold it and come out, and their rifles. */
  detail: string;
  /** Which of the crew's vehicles go in, or null when none can. */
  who: string | null;
  /** What the drive takes, or null when they can't go. */
  cost: string | null;
  /** Why the crew can't drive in now, as a sentence, or null. */
  problem: string | null;
}

/** "The drive takes 1 eighth of the day and 0.7 fuel." */
function costLine(ctx: WastesContext, w: WastesWorld, h: Hideout): string {
  const { steps, fuel } = driveInCost(ctx, w, h);
  if (steps === 0) return 'The drive takes no time or fuel.';
  return `The drive takes ${steps} eighth${steps === 1 ? '' : 's'} of the day and ${tenths(fuel, true)} fuel.`;
}

/** The held camps the crew can drive into from here, each with why it can't now. */
export function driveInRows(ctx: WastesContext, w: WastesWorld): DriveInRow[] {
  return campsInReach(ctx, w).map((h) => {
    const why = driveInProblem(ctx, w, h.id);
    const some = comingTold(ctx, w, h);
    const come =
      some === null ? 'All of them come out to fight.' : `About ${some} come out to fight.`;
    return {
      key: h.id,
      name: h.name,
      detail: `${campDetail(ctx, w, h)} ${come}${heavyLine(ctx, w, h, comingOut(ctx, w, h))}`,
      who: fightVehicles(ctx, w) ?? (rigFights(w) ? 'The rig goes in alone.' : null),
      cost: why ? null : costLine(ctx, w, h),
      problem: why && sentence(why),
    };
  });
}
