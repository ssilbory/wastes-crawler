// Ace Driver 2's free mod, one to each vehicle (vendor/cwn-srd/ 1.6.1, 2.8.2): built at a garage
// for the rent alone, no upkeep, and working while that driver is aboard (Sam's calls, docs/
// rules-adaptation.md, Chrome Wastes: Ace free mod).
import type {
  Operator,
  VehicleMod,
  WastesSite,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import {
  ACE_FREE_MOD_CHANGE_DAYS,
  aceDriverFreeMod,
  canBuildMod,
  modBuildDays,
} from '../../../rules/cwn/mods.ts';
import type { Rng } from '../../../rules/rng.ts';
import { focusLevel, modTech } from '../gear-mods.ts';
import { modsOf } from '../vehicle-mods.ts';
import { turnedBefore } from './infection.ts';
import { hasVehicle, hostName, hostOf, type VehicleRef } from './chassis.ts';
import { clampHost, garageHere, hostProblem, neededBy, toolsReach, vehicleGone } from './garage.ts';
import { fitProblem, offProblem } from './fit.ts';
import { modCrew, needsText } from './mod-crew.ts';
import { payFor, type Payment } from './money.ts';
import { seatsProblem } from './passengers.ts';
import { busy, paymentProblem, siteHere } from './sites.ts';
import { present } from './party.ts';
import { passDays } from './rig-fights.ts';
import { addLog, type WastesContext } from './world.ts';

export interface AceOffer {
  mod: VehicleMod;
  /** The garage's rent: the mod itself is free. */
  dollars: number;
  days: number;
  problem: string | null;
}

const aces = (crew: readonly Operator[]): Operator[] =>
  crew.filter((o) => aceDriverFreeMod(focusLevel(o, 'ace-driver'), false));

export const rigModName = (ctx: WastesContext, id: string): string =>
  modsOf(ctx.data, ctx.rules.vehicles).find((m) => m.id === id)?.name ?? id;

/** The Ace Driver who'd build the mod: whoever built the last one, if they can, else the first. */
const builder = (
  w: WastesWorld,
  mod: VehicleMod,
  ref: VehicleRef,
  crew: readonly Operator[] = present(w),
): Operator | undefined => {
  const able = aces(crew).filter((o) =>
    canBuildMod(modTech(o), { fix: mod.fix, drive: mod.drive }),
  );
  return able.find((o) => o.id === hostOf(w, ref).ace?.driver) ?? able[0];
};

/**
 * The mods an Ace Driver 2 with the group could add to a vehicle for free, or swap its free one
 * for: one to a vehicle, taking its usual days the first time and a week to change. None without
 * such a driver.
 */
export function aceOffers(ctx: WastesContext, w: WastesWorld, ref: VehicleRef = 'rig'): AceOffer[] {
  if (aces(present(w)).length === 0 || !hasVehicle(w, ref)) return [];
  const garage = garageHere(ctx, w);
  const h = hostOf(w, ref);
  const now = h.ace?.mod;
  return modsOf(ctx.data, ctx.rules.vehicles)
    .filter((m) => m.id !== now)
    .map((mod) => {
      const needs = { fix: mod.fix, drive: mod.drive };
      const { assistant } = modCrew(w, needs, { dollars: 0, components: 0 });
      const days = now ? ACE_FREE_MOD_CHANGE_DAYS : modBuildDays(needs, assistant, true);
      const to = { mods: [...h.mods, mod.id] };
      let problem =
        busy(w) ??
        hostProblem(w, ref) ??
        fitProblem(ctx, w, to, ref) ??
        seatsProblem(ctx, w, to, ref);
      if (!garage) problem = 'there’s no garage here';
      else if (!builder(w, mod, ref)) problem = `needs an Ace Driver with ${needsText(needs)}`;
      return { mod, dollars: (garage?.rentPerDay ?? 0) * days, days, problem };
    });
}

/** Takes the free mod off a vehicle; hit points and fuel past what it now holds are lost. */
export function takeAceOff(ctx: WastesContext, w: WastesWorld, ref: VehicleRef = 'rig'): void {
  delete hostOf(w, ref).ace;
  clampHost(ctx, w, ref);
}

/** Builds the free mod onto a vehicle in place of any before it, and waits out the days. */
export function buildAceMod(
  ctx: WastesContext,
  w: WastesWorld,
  id: string,
  pay: Payment,
  rng: Rng,
  ref: VehicleRef = 'rig',
): string | null {
  const why = busy(w) ?? hostProblem(w, ref);
  if (why) return why;
  const offer = aceOffers(ctx, w, ref).find((o) => o.mod.id === id);
  if (!offer) return 'no such mod';
  if (offer.problem) return offer.problem;
  const unpaid =
    paymentProblem(siteHere(ctx, w) as WastesSite, pay) ?? payFor(ctx, w, offer.dollars, pay);
  if (unpaid) return unpaid;
  const driver = builder(w, offer.mod, ref) as Operator;
  hostOf(w, ref).ace = { mod: id, driver: driver.id };
  clampHost(ctx, w, ref);
  const on = hostName(ctx, w, ref);
  addLog(
    w,
    `${driver.name} builds ${offer.mod.name} onto ${on} for free: ${offer.days} days, $${offer.dollars} of rent.`,
  );
  const began = present(w).map((o) => o.id);
  passDays(ctx, w, rng, offer.days);
  if (vehicleGone(w, ref, on)) return null;
  // Foes at a parked rig bring its crew into play, so those who began are looked up by id.
  const finisher = builder(
    w,
    offer.mod,
    ref,
    w.crew.filter((o) => began.includes(o.id)),
  );
  if (!finisher) {
    turnedBefore(w, driver, `${offer.mod.name} was done`);
    takeAceOff(ctx, w, ref);
    return null;
  }
  hostOf(w, ref).ace = { mod: id, driver: finisher.id };
  addLog(w, `Day ${w.day}. ${offer.mod.name} is done.`);
  return null;
}

/** Why a vehicle's free mod can't be stripped off now, or null. */
export function aceStripProblem(
  ctx: WastesContext,
  w: WastesWorld,
  ref: VehicleRef = 'rig',
): string | null {
  const why = busy(w) ?? hostProblem(w, ref);
  if (why) return why;
  const h = hostOf(w, ref);
  if (!h.ace) return `${hostName(ctx, w, ref)} has no such mod`;
  const needed = neededBy(ctx, h.ace.mod, h.mods);
  if (needed) return needed;
  const off = offProblem(ctx, w, { mods: h.mods }, ref);
  if (off) return off;
  return toolsReach(ctx, w, ref) ? null : 'it takes a garage or a Tool Rack';
}
