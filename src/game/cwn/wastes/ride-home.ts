// A camp's vehicle driven to the parked rig (docs/rules-adaptation.md, Stolen vehicles).
import type { Away, Ride, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { fuelPerHex } from '../../../rules/cwn/raids.ts';
import { hexKey, type Hex } from '../../../rules/hex.ts';
import type { Rng } from '../../../rules/rng.ts';
import { heldAt, rideName } from './hideouts.ts';
import { brokenDownOf } from './chassis.ts';
import { brokenText, modelOf, theVehicle } from './fleet.ts';
import { partyVehicle } from './party.ts';
import { passSteps } from './infection.ts';
import { rejoinRig } from './leave.ts';
import { route, viewOf } from './map.ts';
import { busy } from './sites.ts';
import { DAY_SPENT } from './travel.ts';
import { addLog, explore, type WastesContext } from './world.ts';

/** The vehicle the party has: in the camp still, or out on the map. */
export const rideOf = (w: WastesWorld): Ride | null => w.crawl?.raid?.ride ?? w.away?.ride ?? null;

/**
 * The drive to the rig: the quickest way round the other camps still held, or null when there is
 * none; fuel a hex and in all, and the fuel there is. A party out in a kept vehicle tows the
 * stolen one on its own tank; else the stolen one runs on its tank, then the party's cans.
 */
export function rideNeeds(
  ctx: WastesContext,
  w: WastesWorld,
): { path: Hex[] | null; burn: number; need: number; have: number } | null {
  const ride = rideOf(w);
  if (!ride || !w.away) return null;
  const { travel } = ctx.content;
  const view = viewOf(ctx.content, w.map);
  const open = { ...view, passable: (h: Hex) => view.passable(h) && !heldAt(ctx, w, h) };
  const path = route(open, w.position, w.away.rigAt, travel);
  const by = partyVehicle(w) ?? ride;
  const tank = ctx.content.fuel.tankUnits[modelOf(ctx, by).size];
  const burn = fuelPerHex(tank, travel.roadSteps, travel.stepsPerDay, by.fault);
  return { path, burn, need: (path?.length ?? 0) * burn, have: by.fuel + w.away.fuel };
}

/** Why the party can't drive its vehicle to the rig, or null. */
export function driveProblem(ctx: WastesContext, w: WastesWorld): string | null {
  const needs = rideNeeds(ctx, w);
  if (!needs) return 'the party has no vehicle';
  if (w.crawl?.fight) return 'deal with the foes first';
  const v = partyVehicle(w);
  if (v?.hp === 0) return `${theVehicle(ctx, v)} is disabled and can’t tow it`;
  if (v && brokenDownOf(v)) return brokenText(ctx, v);
  if (v && !v.driver) return `the party needs someone at the wheel of ${theVehicle(ctx, v)}`;
  if (!needs.path) return 'there’s no way to the rig that keeps clear of the camps';
  if (needs.need <= needs.have + 1e-9) return null;
  const reach = Math.floor((needs.have + 1e-9) / needs.burn);
  return `the vehicle has fuel for ${reach} hexes, and the rig is ${needs.path.length} away`;
}

/** Burns a hex's fuel: the driven vehicle's tank first, then the party's cans. */
function burnFuel(away: Away, by: { fuel: number }, burn: number): void {
  const tank = Math.min(by.fuel, burn);
  by.fuel -= tank;
  away.fuel = Math.max(0, away.fuel - (burn - tank));
}

/** Drives toward the rig at road speed as far as the day goes; there, the party gets back in. */
export function driveHome(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  const why = busy(w) ?? driveProblem(ctx, w);
  if (why) return why;
  const away = w.away as Away;
  const ride = away.ride as Ride;
  const { path, burn } = rideNeeds(ctx, w) as { path: Hex[]; burn: number };
  const by = partyVehicle(w) ?? ride;
  const name = rideName(ctx, ride).toLowerCase();
  const { roadSteps, stepsPerDay } = ctx.content.travel;
  for (const [i, hex] of path.entries()) {
    if (w.steps + roadSteps > stepsPerDay) {
      if (i === 0) return DAY_SPENT;
      const left = path.length - i;
      addLog(w, `Night falls with the ${name} ${left} hex${left === 1 ? '' : 'es'} from the rig.`);
      return null;
    }
    burnFuel(away, by, burn);
    w.position = { col: hex.col, row: hex.row };
    passSteps(ctx, w, roadSteps);
    if (w.over || w.away !== away) return null;
    explore(w, ctx);
  }
  addLog(w, `The party drives the ${name} to the rig at ${hexKey(w.position)}.`);
  return rejoinRig(ctx, w, rng);
}

/** Leaves the vehicle by the road and goes on on foot. */
export function leaveRide(ctx: WastesContext, w: WastesWorld): string | null {
  const ride = w.away?.ride;
  if (!ride) return 'the party has no vehicle';
  const why = busy(w);
  if (why) return why;
  (w.away as Away).ride = null;
  addLog(w, `The party leaves the ${rideName(ctx, ride).toLowerCase()} by the road.`);
  return null;
}
