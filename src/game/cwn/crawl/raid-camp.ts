// In and out of a raider camp, and its vehicle (docs/rules-adaptation.md, Raider camps, Stolen
// vehicles; vendor/cwn-srd/ 2.1.3 mission time, 2.3.1 skill checks).
import type { Away, Ride, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { cwnSkillCheck } from '../../../rules/cwn/core.ts';
import { byNight } from '../../../rules/cwn/raids.ts';
import type { Rng } from '../../../rules/rng.ts';
import { campName, hideoutAt, hideoutState, rideName, vehicleLeft } from '../wastes/hideouts.ts';
import { onFoot } from '../wastes/party.ts';
import { busy } from '../wastes/sites.ts';
import { driveHome, driveProblem } from '../wastes/ride-home.ts';
import { DAY_SPENT } from '../wastes/travel.ts';
import { addLog, type WastesContext } from '../wastes/world.ts';
import { bestCheck, bestOf } from './act.ts';
import { spend } from './hazards.ts';
import { here, liveAt, type Crawl, type SiteState } from './levels.ts';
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
  if (w.away?.ride) return 'the party is in a vehicle: drive it to the rig, or leave it';
  return onFoot(w) ? null : 'park the rig and go on foot';
}

/** An earlier raid's survivors go back to bed and cameras forget; traps stay as they were. */
function resettle(w: WastesWorld, id: string): void {
  const site = w.sites[id] as SiteState;
  const done = site.done.filter((k) => !k.endsWith(':foes'));
  const spotted = site.spotted.filter((k) => !k.endsWith(':camera'));
  w.sites = { ...w.sites, [id]: { ...site, done, spotted } };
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
    runnerAt: vehicleLeft(state) ? r.runnerRound : null,
    ride: null,
  };
  enterCrawl(ctx, w, h.id, raid);
  resettle(w, h.id);
  addLog(
    w,
    night
      ? `The party creeps into ${campName(h)} under cover of dark.`
      : `The party goes into ${campName(h)} by day, and the camp is awake.`,
  );
  return null;
}

/** Takes the vehicle here: a minute, Dex/Sneak with lockpicks or Int/Fix with tools. */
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
  spend(ctx, w, rng, ctx.content.raids.vehicleMinutes);
  return null;
}

/** Drives out of the camp toward the rig; the time inside comes off the day first. */
export function driveToRig(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  const why = driveProblem(ctx, w);
  if (why) return why;
  const ride = (w.crawl as Crawl).raid?.ride as Ride;
  const name = rideName(ctx, ride).toLowerCase();
  if (!exitCrawl(ctx, w)) return null;
  (w.away as Away).ride = ride;
  const drove = driveHome(ctx, w, rng);
  if (drove !== DAY_SPENT) return drove;
  addLog(w, `The party gets the ${name} out of the camp as night falls.`);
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
