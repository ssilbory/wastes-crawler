// A camp's vehicle driven to the parked rig (docs/rules-adaptation.md, Stolen vehicles).
import type { Away, Ride, Vehicle, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { fuelPerHex } from '../../../rules/cwn/raids.ts';
import { hexKey, type Hex } from '../../../rules/hex.ts';
import type { Rng } from '../../../rules/rng.ts';
import { rideName } from './hideouts.ts';
import { passSteps } from './infection.ts';
import { rejoinRig } from './leave.ts';
import { route, viewOf } from './map.ts';
import { busy } from './sites.ts';
import { DAY_SPENT } from './travel.ts';
import { addLog, explore, type WastesContext } from './world.ts';

/** The vehicle the party has: in the camp still, or out on the map. */
export const rideOf = (w: WastesWorld): Ride | null => w.crawl?.raid?.ride ?? w.away?.ride ?? null;

/** The drive to the rig: the quickest way, fuel a hex and in all, and the fuel there is. */
export function rideNeeds(
  ctx: WastesContext,
  w: WastesWorld,
): { path: Hex[]; burn: number; need: number; have: number } | null {
  const ride = rideOf(w);
  if (!ride || !w.away) return null;
  const { travel } = ctx.content;
  // The party walked here from the rig, so there is a way back.
  const path = route(viewOf(ctx.content, w.map), w.position, w.away.rigAt, travel) as Hex[];
  const v = ctx.data.vehicles.find((x) => x.id === ride.model) as Vehicle;
  const tank = ctx.content.fuel.tankUnits[v.size];
  const burn = fuelPerHex(tank, travel.roadSteps, travel.stepsPerDay, ride.fault);
  return { path, burn, need: path.length * burn, have: ride.fuel + w.away.fuel };
}

/** Why the party can't drive its vehicle to the rig, or null. */
export function driveProblem(ctx: WastesContext, w: WastesWorld): string | null {
  const needs = rideNeeds(ctx, w);
  if (!needs) return 'the party has no vehicle';
  if (w.crawl?.fight) return 'deal with the foes first';
  if (needs.need <= needs.have + 1e-9) return null;
  const reach = Math.floor((needs.have + 1e-9) / needs.burn);
  return `the vehicle has fuel for ${reach} hexes, and the rig is ${needs.path.length} away`;
}

/** Burns a hex's fuel: the vehicle's tank first, then the party's cans. */
function burnFuel(away: Away, ride: Ride, burn: number): void {
  const tank = Math.min(ride.fuel, burn);
  ride.fuel -= tank;
  away.fuel = Math.max(0, away.fuel - (burn - tank));
}

/** Drives toward the rig at road speed as far as the day goes; there, the party gets back in. */
export function driveHome(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  const why = busy(w) ?? driveProblem(ctx, w);
  if (why) return why;
  const away = w.away as Away;
  const ride = away.ride as Ride;
  const { path, burn } = rideNeeds(ctx, w) as NonNullable<ReturnType<typeof rideNeeds>>;
  const name = rideName(ctx, ride).toLowerCase();
  const { roadSteps, stepsPerDay } = ctx.content.travel;
  for (const [i, hex] of path.entries()) {
    if (w.steps + roadSteps > stepsPerDay) {
      if (i === 0) return DAY_SPENT;
      const left = path.length - i;
      addLog(w, `Night falls with the ${name} ${left} hex${left === 1 ? '' : 'es'} from the rig.`);
      return null;
    }
    burnFuel(away, ride, burn);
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
