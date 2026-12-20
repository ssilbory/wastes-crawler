// Stripping mods off the vehicles and the crew's gear (vendor/cwn-srd/ 2.8.2, 3.9.2): a day's work, which
// in the wild ends in a night's camp, with foes about (Sam's calls, docs/rules-adaptation.md, Chrome
// Wastes: Gear mods, Camp).
import type { AceMod, CampPlan, FittedMod, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { stripRefund } from '../../../rules/cwn/mods.ts';
import type { Rng } from '../../../rules/rng.ts';
import { playedMods } from '../gear-mods.ts';
import { aceStripProblem, rigModName, takeAceOff } from './ace-mod.ts';
import { factorySlotsOf, hostName, hostOf, type VehicleRef } from './chassis.ts';
import { planFor, sanitizePlan } from './camp-plan.ts';
import { paidAt, rigStripProblem, takeOff } from './garage.ts';
import { refit, stripProblem } from './gear-build.ts';
import { savedText } from './mod-crew.ts';
import { gearAt, rejoinStack, type GearLine, type GearPlace } from './modded-gear.ts';
import { spendNight } from './night.ts';
import { pack } from './party.ts';
import { passDays } from './rig-fights.ts';
import { siteHere } from './sites.ts';
import { addLog, type WastesContext } from './world.ts';

/**
 * The night after a day's stripping in the wild: the watch of the plan given, else of the last or
 * the suggested one, and sleep for the rest. Null at a site, where the day passes and nothing comes.
 */
export function stripNight(ctx: WastesContext, w: WastesWorld, plan?: CampPlan): CampPlan | null {
  if (siteHere(ctx, w)) return null;
  const jobs = Object.entries(plan ? sanitizePlan(ctx, w, plan) : planFor(ctx, w));
  return Object.fromEntries(jobs.map(([id, job]) => [id, job === 'watch' ? job : 'sleep']));
}

/** The day a stripped mod took, and in the wild the night after it. */
function endDay(ctx: WastesContext, w: WastesWorld, rng: Rng, night: CampPlan | null): void {
  if (night) spendNight(ctx, w, rng, night);
  else passDays(ctx, w, rng, 1);
}

/**
 * Strips a mod off a vehicle at a garage or with a Tool Rack, which serves as a makeshift workshop
 * (3.9.2), giving back half the special components paid for it, rounded up, and none for a factory
 * mod (Sam's call). A tier the next one needs stays until that one goes.
 */
export function removeMod(
  ctx: WastesContext,
  w: WastesWorld,
  id: string,
  rng: Rng,
  ref: VehicleRef = 'rig',
): string | null {
  const why = rigStripProblem(ctx, w, id, ref);
  if (why) return why;
  const night = stripNight(ctx, w);
  const h = hostOf(w, ref);
  const at = h.mods.lastIndexOf(id);
  const back = factorySlotsOf(h).has(at) ? 0 : stripRefund(paidAt(ctx, w, at, ref));
  takeOff(ctx, w, at, ref);
  pack(w).components += back;
  const off = `${rigModName(ctx, id)} off ${hostName(ctx, w, ref)}`;
  addLog(w, `The crew spends the day stripping ${off}${savedText(back)}.`);
  endDay(ctx, w, rng, night);
  return null;
}

/** Strips an Ace Driver's free mod off a vehicle, as any other, with no components to save. */
export function stripAceMod(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  ref: VehicleRef = 'rig',
): string | null {
  const why = aceStripProblem(ctx, w, ref);
  if (why) return why;
  const night = stripNight(ctx, w);
  const { mod } = hostOf(w, ref).ace as AceMod;
  takeAceOff(ctx, w, ref);
  const off = `${rigModName(ctx, mod)} off ${hostName(ctx, w, ref)}`;
  addLog(w, `The crew spends the day stripping ${off}.`);
  endDay(ctx, w, rng, night);
  return null;
}

/**
 * Strips a mod off a piece of gear where its kind is built, giving back half the special components
 * paid for it, rounded up (2.8.2, Sam's call).
 */
export function stripGearMod(
  ctx: WastesContext,
  w: WastesWorld,
  place: GearPlace,
  id: string,
  rng: Rng,
  /** A camp plan not confirmed yet, for the night's watch. */
  plan?: CampPlan,
): string | null {
  const why = stripProblem(ctx, w, place, id);
  if (why) return why;
  const night = stripNight(ctx, w, plan);
  const { owner, target, serial } = gearAt(ctx, w, place) as GearLine;
  const fitted = target.mods.find((m) => m.id === id) as FittedMod;
  const played = playedMods(ctx.data, ctx.rules.mods, place.kind).find((m) => m.id === id);
  refit(
    ctx,
    w,
    place,
    target.mods.filter((m) => m !== fitted),
  );
  if (serial) rejoinStack(w, serial);
  const back = stripRefund(fitted.paid ?? played?.components ?? 0);
  pack(w).components += back;
  addLog(
    w,
    `The crew spends the day stripping ${played?.name ?? id} off ${owner}'s ${target.item.name}${savedText(back)}.`,
  );
  endDay(ctx, w, rng, night);
  return null;
}
