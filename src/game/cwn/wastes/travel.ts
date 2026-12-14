// Driving the rig across the wastes (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Speed,
// Fuel), camping (CWN 2.5.3 natural healing), highways between maps, and refueling at a gate.
import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { fuelForSteps, hexSteps, naturalHealing } from '../../../rules/cwn/wastes.ts';
import { distance, hexKey, neighbors, type Hex } from '../../../rules/hex.ts';
import type { Rng } from '../../../rules/rng.ts';
import { meet, rollEncounter } from './encounters.ts';
import { route, viewOf } from './map.ts';
import { canFieldFix, repairRig } from './road.ts';
import { dailyCare } from './care.ts';
import { refreshAccess } from './access.ts';
import { morningMagic } from './magic.ts';
import { passSteps, worsen } from './infection.ts';
import { hasArt } from '../graced.ts';
import { hasTrait } from '../race.ts';
import { VITALITY_HEALING } from '../../../rules/cwn/graced.ts';
import { payFor, type Payment } from './money.ts';
import { paymentProblem, siteHere } from './sites.ts';
import { brokenDown, upkeep } from './upkeep.ts';
import { addLog, explore, rigDaily, type WastesContext } from './world.ts';
import { fuelPrice, fuelSpace, storeFuel } from './fuel.ts';

export type { Payment } from './money.ts';

export const NO_FUEL = 'not enough fuel';
/** What a drive says when there isn't time left today for the next hex. */
export const DAY_SPENT = 'the day is spent: make camp';

function blocked(w: WastesWorld): string | null {
  if (w.over) return 'the game is over';
  if (w.encounter) return 'deal with the encounter first';
  return w.crawl ? 'the crew is inside a site' : null;
}

/** One hex's drive: time, fuel, the land seen, and the encounter check (or a scout's word on it). */
export function step(ctx: WastesContext, w: WastesWorld, to: Hex, rng: Rng): string | null {
  const stop = blocked(w);
  if (stop) return stop;
  const view = viewOf(ctx.content, w.map);
  if (distance(w.position, to) !== 1 || !view.passable(to)) return 'the rig can’t go there';
  if (w.rig.hp === 0) {
    return canFieldFix(ctx, w)
      ? 'the rig is disabled: make camp to fix it'
      : 'the rig is disabled and needs a Tool Rack or a workshop to be fixed';
  }
  if (brokenDown(w)) return 'the rig has broken down: a mod went a week without upkeep';
  const steps = hexSteps(view.danger(to) === 'road', ctx.content.travel);
  if (w.steps + steps > ctx.content.travel.stepsPerDay) return DAY_SPENT;
  const fuel = fuelForSteps(rigDaily(ctx, w), steps, ctx.content.travel.stepsPerDay);
  if (w.rig.fuel + w.rig.spare + 1e-9 < fuel) return NO_FUEL;
  w.position = { col: to.col, row: to.row };
  passSteps(ctx, w, steps);
  // The tank empties first; then the crew pours in the jerrycans.
  const fromSpare = Math.max(0, fuel - w.rig.fuel);
  w.rig.fuel = Math.max(0, w.rig.fuel - fuel);
  w.rig.spare = Math.max(0, w.rig.spare - fromSpare);
  if (w.over) return null;
  explore(w, ctx);
  const key = hexKey(to);
  const scouted = key in w.scouted;
  const entry = scouted ? (w.scouted[key] as number) : rollEncounter(ctx, w, to, rng);
  w.scouted = Object.fromEntries(Object.entries(w.scouted).filter(([k]) => k !== key));
  const site = view.site(to);
  if (site) addLog(w, `The rig reaches ${site.name}.`);
  if (entry >= 0) meet(ctx, w, entry, scouted, rng);
  return null;
}

// Driving can still be possible when another neighbor is too expensive.
// Scavenging eligibility stays with fuelShortfall.
export function fuelExit(ctx: WastesContext, w: WastesWorld, next?: Hex) {
  if (w.rig.hp === 0 || brokenDown(w)) return null;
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

/** Drives toward a hex until it's reached, something happens, or the rig must stop. */
export function driveTo(
  ctx: WastesContext,
  w: WastesWorld,
  to: Hex,
  rng: Rng,
  /** Append only the hexes entered, including any that triggered encounters. */
  trail?: Hex[],
): string | null {
  const path = route(viewOf(ctx.content, w.map), w.position, to, ctx.content.travel);
  if (!path) return 'there’s no way there';
  for (const h of path) {
    const why = step(ctx, w, h, rng);
    if (why) return why;
    trail?.push(h);
    if (w.over || w.encounter) return null;
  }
  return null;
}

/**
 * A day ends at the rig: the living heal (2.5.3), living costs and cyber upkeep come due
 * (care.ts), drones recharge, the techs keep up the rig's mods (2.8.3), and the crew works on the
 * rig (road.ts).
 */
export function passDay(ctx: WastesContext, w: WastesWorld, rng: Rng): void {
  // The night's shifts worsen an infection too (Sam's call, 8f2).
  worsen(ctx, w, w.steps, ctx.content.travel.stepsPerDay);
  if (w.over) return;
  w.day += 1;
  w.steps = 0;
  // 2.5.3: the Frail don't heal naturally; Refulgent Vitality heals twice as much (6.3.1.1).
  w.crew = w.crew.map((o) => {
    if (w.frail.some((f) => f.id === o.id)) return o;
    // A troll's Fast healing (8f1) does the same, and the two don't add up.
    const fast =
      hasArt(ctx.data, o, 'refulgent-vitality') || hasTrait(ctx.rules, o, 'fast-healing');
    const healed = naturalHealing(o.level) * (fast ? VITALITY_HEALING : 1);
    return { ...o, hp: Math.min(o.maxHp, o.hp + healed) };
  });
  dailyCare(ctx, w, rng);
  refreshAccess(ctx, w);
  morningMagic(ctx, w);
  w.dronesFlown = [];
  w.scouted = {};
  upkeep(ctx, w);
  repairRig(ctx, w);
}

/** Makes camp at the rig and sleeps through to the next day. */
export function camp(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  const stop = blocked(w);
  if (stop) return stop;
  passDay(ctx, w, rng);
  if (!w.over) addLog(w, `Day ${w.day}. The crew wakes in the rig.`);
  return null;
}

/** Takes the highway off the map's edge onto the next map. */
export function takeExit(ctx: WastesContext, w: WastesWorld): string | null {
  const stop = blocked(w);
  if (stop) return stop;
  const exit = viewOf(ctx.content, w.map).exit(w.position);
  if (!exit) return 'no highway leaves the map here';
  w.map = exit.to.map;
  w.position = { col: exit.to.col, row: exit.to.row };
  w.scouted = {};
  explore(w, ctx);
  addLog(w, `The rig takes ${exit.name}: ${viewOf(ctx.content, w.map).map.name}.`);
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
  if (capacity <= 1e-9) return 'the tank and the jerrycans are full';
  if (amount !== undefined && (!Number.isFinite(amount) || amount <= 0))
    return 'enter a positive amount of fuel';
  if (amount !== undefined && amount > capacity + 1e-9) return 'that much fuel won’t fit';
  const units = Math.min(amount ?? capacity, capacity);
  const dollars = fuelPrice(ctx, w, units);
  const unpaid = paymentProblem(site, pay) ?? payFor(ctx, w, dollars, pay);
  if (unpaid) return unpaid;
  storeFuel(ctx, w, units, 'fuel');
  const sale = amount === undefined ? 'fills up' : `buys ${units} units of fuel`;
  addLog(w, `The rig ${sale} at ${site.name} for $${dollars} in ${pay}.`);
  return null;
}

/**
 * How much fuel the rig lacks for the cheapest passable neighbor it can't reach, or 0 when it can
 * reach them all. A highway hex in reach doesn't hide the shortfall for open ground beside it.
 */
export function fuelShortfall(ctx: WastesContext, w: WastesWorld): number {
  if (w.rig.hp === 0 || brokenDown(w)) return 0;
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
  const stop = blocked(w);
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
