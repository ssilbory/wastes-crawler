// Ace Driver 2's free mod on the rig (vendor/cwn-srd/ 1.6.1, 2.8.2): built at a garage for the rent
// alone, no upkeep, and working while that driver is in the crew (Sam's call, docs/
// rules-adaptation.md, Chrome Wastes: Gear mods).
import type {
  AceMod,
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
import { passDay } from './day.ts';
import { turnedBefore } from './infection.ts';
import { fitProblem, garageHere, neededBy } from './garage.ts';
import { modCrew, needsText } from './mod-crew.ts';
import { payFor, type Payment } from './money.ts';
import { seatsProblem } from './passengers.ts';
import { busy, paymentProblem, siteHere } from './sites.ts';
import { needsRig } from './party.ts';
import { addLog, fittedTank, rigStats, type WastesContext } from './world.ts';

export interface AceOffer {
  mod: VehicleMod;
  /** The garage's rent: the mod itself is free. */
  dollars: number;
  days: number;
  problem: string | null;
}

const aces = (w: WastesWorld): Operator[] =>
  w.crew.filter((o) => aceDriverFreeMod(focusLevel(o, 'ace-driver'), false));

const modName = (ctx: WastesContext, id: string): string =>
  modsOf(ctx.data, ctx.rules.vehicles).find((m) => m.id === id)?.name ?? id;

/** The Ace Driver who'd build the mod: whoever built the last one, if they can, else the first. */
const builder = (w: WastesWorld, mod: VehicleMod): Operator | undefined => {
  const able = aces(w).filter((o) => canBuildMod(modTech(o), { fix: mod.fix, drive: mod.drive }));
  return able.find((o) => o.id === w.rig.ace?.driver) ?? able[0];
};

/**
 * The mods an Ace Driver 2 could add to the rig for free, or swap the free one for: one to a
 * rig, taking its usual days the first time and a week to change. None without such a driver.
 */
export function aceOffers(ctx: WastesContext, w: WastesWorld): AceOffer[] {
  if (aces(w).length === 0) return [];
  const garage = garageHere(ctx, w);
  const now = w.rig.ace?.mod;
  return modsOf(ctx.data, ctx.rules.vehicles)
    .filter((m) => m.id !== now)
    .map((mod) => {
      const needs = { fix: mod.fix, drive: mod.drive };
      const { assistant } = modCrew(w, needs, { dollars: 0, components: 0 });
      const days = now ? ACE_FREE_MOD_CHANGE_DAYS : modBuildDays(needs, assistant, true);
      const mods = [...w.rig.mods, mod.id];
      let problem = fitProblem(ctx, w, mods) ?? seatsProblem(ctx, w, mods);
      if (!garage) problem = 'there’s no garage here';
      else if (!builder(w, mod)) problem = `needs an Ace Driver with ${needsText(needs)}`;
      return { mod, dollars: (garage?.rentPerDay ?? 0) * days, days, problem };
    });
}

/** Takes the free mod off the rig; fuel past a smaller tank is lost. */
function takeAceOff(ctx: WastesContext, w: WastesWorld): void {
  delete w.rig.ace;
  w.rig.fuel = Math.min(w.rig.fuel, fittedTank(ctx, w));
}

/** Builds the free mod onto the rig in place of any before it, and waits out the days. */
export function buildAceMod(
  ctx: WastesContext,
  w: WastesWorld,
  id: string,
  pay: Payment,
  rng: Rng,
): string | null {
  const why = busy(w) ?? needsRig(w);
  if (why) return why;
  const offer = aceOffers(ctx, w).find((o) => o.mod.id === id);
  if (!offer) return 'no such mod';
  if (offer.problem) return offer.problem;
  const unpaid =
    paymentProblem(siteHere(ctx, w) as WastesSite, pay) ?? payFor(ctx, w, offer.dollars, pay);
  if (unpaid) return unpaid;
  const driver = builder(w, offer.mod) as Operator;
  w.rig.ace = { mod: id, driver: driver.id };
  w.rig.fuel = Math.min(w.rig.fuel, fittedTank(ctx, w));
  addLog(
    w,
    `${driver.name} builds ${offer.mod.name} onto the rig for free: ${offer.days} days, $${offer.dollars} of rent.`,
  );
  for (let i = 0; i < offer.days; i++) passDay(ctx, w, rng);
  const finisher = builder(w, offer.mod);
  if (!finisher) {
    turnedBefore(w, driver, `${offer.mod.name} was done`);
    takeAceOff(ctx, w);
    return null;
  }
  w.rig.ace = { mod: id, driver: finisher.id };
  addLog(w, `Day ${w.day}. ${offer.mod.name} is done.`);
  return null;
}

/** Why the free mod can't be stripped off now, or null. */
export function aceStripProblem(ctx: WastesContext, w: WastesWorld): string | null {
  const why = busy(w) ?? needsRig(w);
  if (why) return why;
  if (!w.rig.ace) return 'the rig has no such mod';
  const needed = neededBy(ctx, w.rig.ace.mod, w.rig.mods);
  if (needed) return needed;
  const seats = seatsProblem(ctx, w, w.rig.mods);
  if (seats) return seats;
  const tools = garageHere(ctx, w) || rigStats(ctx, w).services.includes('tool-rack');
  return tools ? null : 'it takes a garage or a Tool Rack';
}

/** Strips the free mod off, as any mod (2.8.2): a day's work, with no components to save. */
export function stripAceMod(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  const why = aceStripProblem(ctx, w);
  if (why) return why;
  const { mod } = w.rig.ace as AceMod;
  takeAceOff(ctx, w);
  addLog(w, `The crew spends the day stripping ${modName(ctx, mod)} off the rig.`);
  passDay(ctx, w, rng);
  return null;
}
