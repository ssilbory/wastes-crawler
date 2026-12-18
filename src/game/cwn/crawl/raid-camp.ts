// Going in and getting out of a raider camp (Sam's calls, docs/rules-adaptation.md, Chrome Wastes:
// Raider camps): on foot from a parked rig, by night or by day; taking the vehicle with a Fix or
// Sneak check as a lock is picked; and driving it to the rig on what fuel it and the party have.
import type { Away, Ride, Vehicle, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { cwnSkillCheck } from '../../../rules/cwn/core.ts';
import { byNight, fuelPerHex } from '../../../rules/cwn/raids.ts';
import { hexKey, type Hex } from '../../../rules/hex.ts';
import type { Rng } from '../../../rules/rng.ts';
import { campName, hideoutAt, hideoutState, rideName } from '../wastes/hideouts.ts';
import { rejoinRig } from '../wastes/leave.ts';
import { route, viewOf } from '../wastes/map.ts';
import { onFoot } from '../wastes/party.ts';
import { busy } from '../wastes/sites.ts';
import { addLog, explore, type WastesContext } from '../wastes/world.ts';
import { bestCheck, bestOf } from './act.ts';
import { spend } from './hazards.ts';
import { here, liveAt, type Crawl } from './levels.ts';
import { raiseAlert, raidHere, type Raid } from './raid.ts';
import { rollRide, winRaid } from './raid-fight.ts';
import { enterCrawl, exitCrawl } from './walk.ts';

/** Why the party can't raid a camp here now, or null. */
export function raidProblem(ctx: WastesContext, w: WastesWorld): string | null {
  const why = busy(w);
  if (why) return why;
  const h = hideoutAt(ctx, w, w.position);
  if (!h) return 'there’s no known camp here';
  if (hideoutState(w, h).taken) return `${campName(h)} has fallen already`;
  return onFoot(w) ? null : 'park the rig and go on foot';
}

/** Goes into the camp here on foot: by night it sleeps, and by day it's awake. */
export function raidCamp(ctx: WastesContext, w: WastesWorld): string | null {
  const why = raidProblem(ctx, w);
  if (why) return why;
  const h = hideoutAt(ctx, w, w.position) as NonNullable<ReturnType<typeof hideoutAt>>;
  const state = hideoutState(w, h);
  const r = ctx.content.raids;
  const night = byNight(w.steps, r.nightStep);
  const raid: Raid = {
    hideout: h.id,
    alert: night ? 0 : r.dayAlert,
    pool: state.defendersLeft,
    byDay: !night,
    runnerAt: state.ran ? null : r.runnerRound,
    ride: null,
  };
  enterCrawl(ctx, w, h.id, raid);
  addLog(
    w,
    night
      ? `The party creeps into ${campName(h)} under cover of dark.`
      : `The party goes into ${campName(h)} by day, and the camp is awake.`,
  );
  return null;
}

/** Takes the vehicle where the party stands: a lock's time, and Dex/Sneak with lockpicks or Int/Fix with tools. */
export function takeVehicle(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  const crawl = w.crawl;
  if (!crawl?.raid) return 'there’s no vehicle here to take';
  if (crawl.fight) return 'deal with the foes first';
  const h = here(ctx, w);
  const raid = crawl.raid;
  if (raid.ride || raid.runnerAt === null || !liveAt(h, crawl.at).some((f) => f.kind === 'vehicle'))
    return 'there’s no vehicle here to take';
  const best = bestOf(
    [
      bestCheck(ctx, w, 'sneak', 'dex', 'lockpicks'),
      bestCheck(ctx, w, 'fix', 'int', 'kit-basic-tools'),
    ].filter((c) => c !== null),
  );
  if (!best) return 'starting it takes lockpicks or a tool kit';
  const { hideout } = raidHere(ctx, w);
  const name = rideName(ctx, { model: hideout.vehicle }).toLowerCase();
  if (cwnSkillCheck(rng, best.skill, best.mod, ctx.content.raids.vehicleCheck).success) {
    raid.ride = rollRide(ctx, rng, hideout.vehicle);
    raid.runnerAt = null;
    addLog(w, `${best.o.name} gets the ${name} started.`);
    winRaid(ctx, w, rng);
  } else {
    addLog(w, `${best.o.name} can’t get the ${name} started.`);
    raiseAlert(ctx, w, 'The engine coughs and dies.');
  }
  spend(ctx, w, rng, ctx.crawl.rules.lockMinutes);
  return null;
}

/** The drive to the rig: road hexes on the quickest way, the fuel they take, and the fuel there is. */
export function rideNeeds(
  ctx: WastesContext,
  w: WastesWorld,
): { hexes: number; burn: number; need: number; have: number } | null {
  const ride = w.crawl?.raid?.ride;
  if (!ride || !w.away) return null;
  const { travel } = ctx.content;
  // The party walked here from the rig, so there is a way back.
  const path = route(viewOf(ctx.content, w.map), w.position, w.away.rigAt, travel) as Hex[];
  const v = ctx.data.vehicles.find((x) => x.id === ride.model) as Vehicle;
  const tank = ctx.content.fuel.tankUnits[v.size];
  const burn = fuelPerHex(tank, travel.roadSteps, travel.stepsPerDay, ride.fault);
  return { hexes: path.length, burn, need: path.length * burn, have: ride.fuel + w.away.fuel };
}

/** Why the party can't drive the vehicle to the rig, or null. */
export function driveProblem(ctx: WastesContext, w: WastesWorld): string | null {
  const needs = rideNeeds(ctx, w);
  if (!needs) return 'the party has no vehicle';
  if (w.crawl?.fight) return 'deal with the foes first';
  if (needs.need <= needs.have + 1e-9) return null;
  const reach = Math.floor((needs.have + 1e-9) / needs.burn);
  return `the vehicle has fuel for ${reach} hexes, and the rig is ${needs.hexes} away`;
}

/**
 * Drives the stolen vehicle to the parked rig at road speed, its tank first and then the party's
 * cans; the party gets back in, and the vehicle waits at the rig to be sold.
 */
export function driveToRig(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  const why = driveProblem(ctx, w);
  if (why) return why;
  const { hexes, need } = rideNeeds(ctx, w) as NonNullable<ReturnType<typeof rideNeeds>>;
  const ride = (w.crawl as Crawl).raid?.ride as Ride;
  const away = w.away as Away;
  const tank = Math.min(ride.fuel, need);
  const kept: Ride = { ...ride, fuel: ride.fuel - tank };
  away.fuel = Math.max(0, away.fuel - (need - tank));
  if (!exitCrawl(ctx, w, hexes * ctx.content.travel.roadSteps)) return null;
  w.position = { ...away.rigAt };
  explore(w, ctx);
  addLog(
    w,
    `The party drives the ${rideName(ctx, ride).toLowerCase()} to the rig at ${hexKey(w.position)}.`,
  );
  rejoinRig(ctx, w, rng);
  w.stash.vehicles = [...w.stash.vehicles, kept];
  return null;
}

/** Leaves the vehicle and walks out of the camp. */
export function leaveVehicle(ctx: WastesContext, w: WastesWorld): string | null {
  const raid = w.crawl?.raid;
  if (!raid?.ride) return 'the party has no vehicle';
  if (w.crawl?.fight) return 'deal with the foes first';
  const name = rideName(ctx, raid.ride).toLowerCase();
  const { hideout } = raidHere(ctx, w);
  if (!exitCrawl(ctx, w)) return null;
  addLog(w, `The party leaves the ${name} and walks out of ${campName(hideout)}.`);
  return null;
}
