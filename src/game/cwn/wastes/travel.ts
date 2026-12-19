// Driving the rig across the wastes (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Speed,
// Fuel), camping (CWN 2.5.3 natural healing), highways between maps, and refueling at a gate.
import type { CampPlan, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { fuelForSteps, hexSteps } from '../../../rules/cwn/wastes.ts';
import { distance, hexKey, neighbors, type Hex } from '../../../rules/hex.ts';
import type { Rng } from '../../../rules/rng.ts';
import { syncJobs } from '../jobs/progress.ts';
import { meet, rollEncounter } from './meetings.ts';
import { route, viewOf } from './map.ts';
import { canFieldFix } from './repairs.ts';
import { passSteps } from './infection.ts';
import { payFor, type Payment } from './money.ts';
import { paymentProblem, siteHere } from './sites.ts';
import { brokenDown } from './upkeep.ts';
import { addLog, explore, rigDaily, type WastesContext } from './world.ts';
import { fuelPrice, fuelSpace, noRoomForFuel, storeFuel } from './fuel.ts';
import { needsRig, onFoot } from './party.ts';
import { blocked, passDay } from './day.ts';
import { rigBarred } from './hideouts.ts';
import { spendNight } from './night.ts';

export type { Payment } from './money.ts';
export { passDay } from './day.ts';

export const NO_FUEL = 'not enough fuel';
/** What a drive says when there isn't time left today for the next hex. */
export const DAY_SPENT = 'the day is spent: make camp';

/** Eighths of a day each kind of hex takes the group being played: walking is slower, and the same. */
export function paceOf(ctx: WastesContext, w: WastesWorld) {
  const { travel } = ctx.content;
  return onFoot(w)
    ? { ...travel, roadSteps: travel.footSteps, offroadSteps: travel.footSteps }
    : travel;
}

/** What stops the rig itself from driving, or null. */
function rigStopped(ctx: WastesContext, w: WastesWorld): string | null {
  if (w.rig.hp === 0) {
    return canFieldFix(ctx, w)
      ? 'the rig is disabled: make camp to fix it'
      : 'the rig is disabled and needs a Tool Rack or a workshop to be fixed';
  }
  return brokenDown(w) ? 'the rig has broken down: a mod went a week without upkeep' : null;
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
  const stopped = away ? null : (rigBarred(ctx, w, to) ?? rigStopped(ctx, w));
  if (stopped) return stopped;
  const steps = hexSteps(view.danger(to) === 'road', paceOf(ctx, w));
  if (w.steps + steps > ctx.content.travel.stepsPerDay) return DAY_SPENT;
  const fuel = away ? 0 : fuelForSteps(rigDaily(ctx, w), steps, ctx.content.travel.stepsPerDay);
  if (w.rig.fuel + w.rig.spare + 1e-9 < fuel) return NO_FUEL;
  w.position = { col: to.col, row: to.row };
  passSteps(ctx, w, steps);
  // The tank empties first; then the crew pours in the jerrycans.
  const fromSpare = Math.max(0, fuel - w.rig.fuel);
  w.rig.fuel = Math.max(0, w.rig.fuel - fuel);
  w.rig.spare = Math.max(0, w.rig.spare - fromSpare);
  if (w.over || w.away !== away) return null;
  explore(w, ctx);
  const key = hexKey(to);
  const scouted = key in w.scouted;
  const entry = scouted ? (w.scouted[key] as number) : rollEncounter(ctx, w, to, rng);
  w.scouted = Object.fromEntries(Object.entries(w.scouted).filter(([k]) => k !== key));
  const site = view.site(to);
  if (site) addLog(w, `The ${who} reaches ${site.name}.`);
  syncJobs(ctx, w, rng);
  if (entry >= 0) meet(ctx, w, entry, scouted, rng);
  return null;
}

// Driving can still be possible when another neighbor is too expensive.
// Scavenging eligibility stays with fuelShortfall.
export function fuelExit(ctx: WastesContext, w: WastesWorld, next?: Hex) {
  if (onFoot(w) || w.rig.hp === 0 || brokenDown(w)) return null;
  const view = viewOf(ctx.content, w.map);
  const adjacent = neighbors(w.position).filter(view.passable);
  if (adjacent.length === 0) return null;
  const travel = ctx.content.travel;
  const daily = rigDaily(ctx, w);
  const canDrive = (h: Hex) => {
    const steps = hexSteps(view.danger(h) === 'road', travel);
    return fuelForSteps(daily, steps, travel.stepsPerDay) <= w.rig.fuel + w.rig.spare + 1e-9;
  };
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
  const barred = away ? null : rigBarred(ctx, w, to);
  if (barred) return barred;
  const view = viewOf(ctx.content, w.map);
  // The rig goes round the camps it knows of.
  const open = away
    ? view
    : { ...view, passable: (h: Hex) => view.passable(h) && !rigBarred(ctx, w, h) };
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
  w.map = exit.to.map;
  w.position = { col: exit.to.col, row: exit.to.row };
  w.scouted = {};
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
 * How much fuel the rig lacks for the cheapest passable neighbor it can't reach, or 0 when it can
 * reach them all. A highway hex in reach doesn't hide the shortfall for open ground beside it.
 */
export function fuelShortfall(ctx: WastesContext, w: WastesWorld): number {
  if (onFoot(w) || w.rig.hp === 0 || brokenDown(w)) return 0;
  const view = viewOf(ctx.content, w.map);
  const travel = ctx.content.travel;
  const carried = w.rig.fuel + w.rig.spare;
  const missing = neighbors(w.position)
    .filter(view.passable)
    .map((h) => {
      const steps = hexSteps(view.danger(h) === 'road', travel);
      return fuelForSteps(rigDaily(ctx, w), steps, travel.stepsPerDay) - carried;
    })
    .filter((m) => m > 1e-9);
  return missing.length > 0 ? Math.min(...missing) : 0;
}

/** Sam's call (Fuel): spend the day finding enough fuel for one neighboring hex. */
export function scavengeFuel(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  const stop = blocked(w) ?? needsRig(w);
  if (stop) return stop;
  const missing = fuelShortfall(ctx, w);
  if (missing === 0) return 'the rig is not stranded for fuel';
  passDay(ctx, w, rng);
  if (!w.over) {
    const found = storeFuel(ctx, w, missing, 'fuel');
    addLog(w, `The crew spends the day scavenging and finds ${found} fuel.`);
  }
  return null;
}
