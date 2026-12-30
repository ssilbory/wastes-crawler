// Driving the rig across the wastes (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Speed,
// Fuel), camping (CWN 2.5.3 natural healing), highways between maps, and refueling at a gate.
import type { CampPlan, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { hexSteps } from '../../../rules/cwn/wastes.ts';
import { distance, hexKey, neighbors, type Hex } from '../../../rules/hex.ts';
import type { Rng } from '../../../rules/rng.ts';
import { syncJobs } from '../jobs/progress.ts';
import { meet, rollEncounter } from './meetings.ts';
import { route, viewOf } from './map.ts';
import { without } from './losses.ts';
import { canFieldFix } from './repairs.ts';
import { passSteps } from './infection.ts';
import { payFor, type Payment } from './money.ts';
import { paymentProblem, siteHere } from './sites.ts';
import { brokenDown } from './upkeep.ts';
import { addLog, explore, type WastesContext } from './world.ts';
import { fuelPrice, fuelSpace, noRoomForFuel, storeFuel } from './fuel.ts';
import { needsRig, onFoot, partyVehicle, walking } from './party.ts';
import { burnHex, hexShort } from './convoy-fuel.ts';
import { driven, rigFleet, theVehicle, towProblem } from './fleet.ts';
import { blocked, passDay } from './day.ts';
import { heldAt, rigBarred } from './hideouts.ts';
import { spendNight } from './night.ts';

export type { Payment } from './money.ts';
export { passDay } from './day.ts';

export const NO_FUEL = 'not enough fuel';
/** What a drive says when there isn't time left today for the next hex. */
export const DAY_SPENT = 'the day is spent: make camp';

/** Eighths of a day each kind of hex takes the group being played: walking is slower, and the same. */
export function paceOf(ctx: WastesContext, w: WastesWorld) {
  const { travel } = ctx.content;
  return walking(w)
    ? { ...travel, roadSteps: travel.footSteps, offroadSteps: travel.footSteps }
    : travel;
}

/** What stops the vehicles of the group being played from driving, or null. */
export function rigStopped(ctx: WastesContext, w: WastesWorld): string | null {
  const v = partyVehicle(w);
  if (v && onFoot(w)) {
    if (v.hp === 0) return `${theVehicle(ctx, v)} is disabled: leave it behind to go on on foot`;
    if (brokenDown(w, v.uid))
      return `${theVehicle(ctx, v)} has broken down: a mod went a week without upkeep`;
    return v.driver ? null : `the party needs someone at the wheel of ${theVehicle(ctx, v)}`;
  }
  if (w.rig.hp === 0) {
    return canFieldFix(ctx, w)
      ? 'the rig is disabled: make camp to fix it'
      : 'the rig is disabled and needs a Tool Rack or a workshop to be fixed';
  }
  if (brokenDown(w)) return 'the rig has broken down: a mod went a week without upkeep';
  return towProblem(ctx, w);
}

/**
 * One hex's drive, or a party's walk, which burns no fuel: time, fuel, the land seen, and the
 * encounter check (or a scout's word on it).
 */
export function step(ctx: WastesContext, w: WastesWorld, to: Hex, rng: Rng): string | null {
  const stop = blocked(w);
  if (stop) return stop;
  const { away } = w;
  const who = away ? 'party' : 'rig';
  const view = viewOf(ctx.content, w.map);
  if (distance(w.position, to) !== 1 || !view.passable(to)) return `the ${who} can’t go there`;
  if (away?.ride) return 'the party is in the vehicle: drive it to the rig, or leave it';
  const stopped = walking(w) ? null : (rigBarred(ctx, w, to) ?? rigStopped(ctx, w));
  if (stopped) return stopped;
  const steps = hexSteps(view.danger(to) === 'road', paceOf(ctx, w));
  if (w.steps + steps > ctx.content.travel.stepsPerDay) return DAY_SPENT;
  if (hexShort(ctx, w, steps) > 0) return NO_FUEL;
  w.position = { col: to.col, row: to.row };
  // Each tank empties first; then the crew pours in the jerrycans.
  burnHex(ctx, w, steps);
  passSteps(ctx, w, steps);
  if (w.over || w.away !== away) return null;
  explore(w, ctx);
  const key = hexKey(to);
  const scouted = key in w.scouted;
  const entry = scouted ? (w.scouted[key] as number) : rollEncounter(ctx, w, to, rng);
  const seen = w.scoutedGroups[key];
  w.scouted = without(w.scouted, key);
  w.scoutedGroups = without(w.scoutedGroups, key);
  const site = view.site(to);
  if (site) addLog(w, `The ${who} reaches ${site.name}.`);
  syncJobs(ctx, w, rng);
  if (entry >= 0) meet(ctx, w, entry, scouted, rng, undefined, seen);
  return null;
}

// Driving can still be possible when another neighbor is too expensive.
// Scavenging eligibility stays with fuelShortfall.
export function fuelExit(ctx: WastesContext, w: WastesWorld, next?: Hex) {
  if (walking(w) || rigStopped(ctx, w)) return null;
  const view = viewOf(ctx.content, w.map);
  const adjacent = neighbors(w.position).filter(view.passable);
  if (adjacent.length === 0) return null;
  const travel = ctx.content.travel;
  const canDrive = (h: Hex) => hexShort(ctx, w, hexSteps(view.danger(h) === 'road', travel)) === 0;
  return {
    reachable: adjacent.find(canDrive),
    routeBlocked: next !== undefined && !canDrive(next),
  };
}

/** Drives or walks toward a hex until it's reached, something happens, or the way must stop. */
export function driveTo(
  ctx: WastesContext,
  w: WastesWorld,
  to: Hex,
  rng: Rng,
  /** Append only the hexes entered, including any that triggered encounters. */
  trail?: Hex[],
): string | null {
  const { away } = w;
  const afoot = walking(w);
  const barred = afoot ? null : rigBarred(ctx, w, to);
  if (barred) return barred;
  const view = viewOf(ctx.content, w.map);
  // Vehicles go round the camps the crew knows of, but for one a party's vehicle drives up to.
  const open = afoot
    ? view
    : {
        ...view,
        passable: (h: Hex) => view.passable(h) && (hexKey(h) === hexKey(to) || !heldAt(ctx, w, h)),
      };
  const path = route(open, w.position, to, paceOf(ctx, w));
  if (!path) return 'there’s no way there';
  for (const h of path) {
    const why = step(ctx, w, h, rng);
    if (why) return why;
    if (w.away !== away) return null;
    trail?.push(h);
    if (w.over || w.encounter) return null;
  }
  return null;
}

/** Makes camp at the rig and sleeps through to the next day, with a plan's jobs if given (night.ts). */
export function camp(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  plan: CampPlan | null = null,
): string | null {
  return spendNight(ctx, w, rng, plan);
}

/** Takes the highway off the map's edge onto the next map. */
export function takeExit(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  const stop = blocked(w) ?? needsRig(w);
  if (stop) return stop;
  const exit = viewOf(ctx.content, w.map).exit(w.position);
  if (!exit) return 'no highway leaves the map here';
  const tows = towProblem(ctx, w);
  if (tows) return tows;
  w.map = exit.to.map;
  w.position = { col: exit.to.col, row: exit.to.row };
  w.scouted = {};
  w.scoutedGroups = {};
  explore(w, ctx);
  addLog(w, `The rig takes ${exit.name}: ${viewOf(ctx.content, w.map).map.name}.`);
  syncJobs(ctx, w, rng);
  return null;
}

/** Buys fuel at local prices, filling the tank before the jerrycans (Sam's call, Fuel). */
export function refuel(
  ctx: WastesContext,
  w: WastesWorld,
  pay: Payment,
  amount?: number,
): string | null {
  const stop = blocked(w);
  if (stop) return stop;
  const site = siteHere(ctx, w);
  if (!site?.services.fuel) return 'there’s no fuel for sale here';
  const room = fuelSpace(ctx, w);
  const capacity = room.fuel + room.spare;
  if (capacity <= 1e-9) return noRoomForFuel(ctx, w);
  if (amount !== undefined && (!Number.isFinite(amount) || amount <= 0))
    return 'enter a positive amount of fuel';
  if (amount !== undefined && amount > capacity + 1e-9) return 'that much fuel won’t fit';
  const units = Math.min(amount ?? capacity, capacity);
  const dollars = fuelPrice(ctx, w, units);
  const unpaid = paymentProblem(site, pay) ?? payFor(ctx, w, dollars, pay);
  if (unpaid) return unpaid;
  storeFuel(ctx, w, units, 'fuel');
  const sale = amount === undefined ? 'fills up' : `buys ${units} units of fuel`;
  addLog(w, `The ${w.away ? 'party' : 'rig'} ${sale} at ${site.name} for $${dollars} in ${pay}.`);
  return null;
}

/**
 * How much fuel the vehicles of the group being played lack for the cheapest passable neighbor
 * they can't reach, or 0 when they can reach them all. A highway hex in reach doesn't hide the shortfall for open ground beside it.
 */
export function fuelShortfall(ctx: WastesContext, w: WastesWorld): number {
  if (walking(w) || rigStopped(ctx, w)) return 0;
  const view = viewOf(ctx.content, w.map);
  const travel = ctx.content.travel;
  const missing = neighbors(w.position)
    .filter(view.passable)
    .map((h) => hexShort(ctx, w, hexSteps(view.danger(h) === 'road', travel)))
    .filter((m) => m > 0);
  return missing.length > 0 ? Math.min(...missing) : 0;
}

/** Sam's call (Fuel): spend the day finding enough fuel for one neighboring hex. */
export function scavengeFuel(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  const v = onFoot(w) ? partyVehicle(w) : null;
  const stop = blocked(w) ?? (v ? null : needsRig(w));
  if (stop) return stop;
  const missing = fuelShortfall(ctx, w);
  if (missing === 0) return `${v ? theVehicle(ctx, v) : 'the rig'} is not stranded for fuel`;
  passDay(ctx, w, rng);
  if (!w.over) {
    // The jerrycans first, where any vehicle short of fuel can draw on it.
    const found = storeFuel(ctx, w, missing, !v && rigFleet(w).some(driven) ? 'spare' : 'fuel');
    addLog(w, `The ${v ? 'party' : 'crew'} spends the day scavenging and finds ${found} fuel.`);
  }
  return null;
}
