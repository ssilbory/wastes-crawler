// Building and stripping the rig's mods (vendor/cwn-srd/ 2.8.2 Crafting Mods, 3.9.4 Vehicle Mods,
// and the house chassis and engine tiers): at a rented garage for now (Sam's call, Garage), with
// the cost in dollars and special components, and the rig laid up while the crew works.
import type {
  Vehicle,
  VehicleMod,
  WastesSite,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import { modBuildDays, modCost, stripRefund } from '../../../rules/cwn/mods.ts';
import { modsOf } from '../vehicle-mods.ts';
import { vehicleStats } from '../vehicles.ts';
import type { Rng } from '../../../rules/rng.ts';
import { viewOf } from './map.ts';
import { payFor, type Payment } from './money.ts';
import { busy, paymentProblem, siteHere } from './sites.ts';
import { passDay } from './day.ts';
import { seatsProblem } from './passengers.ts';
import { crewProblem, modCrew, savedText, unfinished } from './mod-crew.ts';
import { nextSeq } from './modded-gear.ts';
import { needsRig } from './party.ts';
import {
  addLog,
  factorySlots,
  fittedMods,
  fittedTank,
  rigDesign,
  type WastesContext,
} from './world.ts';

export interface ModOffer {
  mod: VehicleMod;
  /** The mod's price plus the garage's rent for the days it takes. */
  dollars: number;
  /** Special components it takes, one fewer for a Tinker 2 (1.6.1). */
  components: number;
  days: number;
  /** Why it can't be built now, or null. */
  problem: string | null;
}

/** The garage where the rig stands, if any. */
export const garageHere = (ctx: WastesContext, w: WastesWorld) =>
  viewOf(ctx.content, w.map).site(w.position)?.services.workshop ?? null;

// cwn-check makes sure the stock rig is a real model, and a built one was checked when built.
const base = (ctx: WastesContext, w: WastesWorld) =>
  (ctx.data.vehicles.find((v) => v.id === rigDesign(ctx, w).model) as Vehicle).cost;

/**
 * What each mod would cost and take at this garage. The tech needs the mod's Fix and Drive; an
 * assistant with Fix-0 halves the time, and the crew works nothing else, halving it again
 * (2.8.2). The best Tinker among the techs builds it, at their price (1.6.1). It must fit the
 * rig's Mass and Power with everything else on it.
 */
export function modOffers(ctx: WastesContext, w: WastesWorld): ModOffer[] {
  const garage = garageHere(ctx, w);
  const parked = needsRig(w);
  return modsOf(ctx.data, ctx.rules.vehicles).map((mod) => {
    const needs = { fix: mod.fix, drive: mod.drive };
    const crew = modCrew(w, needs, {
      dollars: modCost(base(ctx, w), mod.costPercent),
      components: mod.components,
    });
    const { bill } = crew;
    const days = modBuildDays(needs, crew.assistant, true);
    const dollars = bill.dollars + (garage?.rentPerDay ?? 0) * days;
    const problem = garage
      ? (parked ?? crewProblem(w, needs, crew) ?? fitProblem(ctx, w, [...fittedMods(w), mod.id]))
      : 'there’s no garage here';
    return { mod, dollars, components: bill.components, days, problem };
  });
}

/** What's wrong with the rig carrying these mods, or null. */
export const fitProblem = (ctx: WastesContext, w: WastesWorld, mods: string[]): string | null =>
  vehicleStats(ctx.data, ctx.rules.vehicles, { ...rigDesign(ctx, w), mods }).problems[0] ?? null;

/** The next tier among these mods that needs this one under it, in words, or null. */
export function neededBy(ctx: WastesContext, id: string, mods: readonly string[]): string | null {
  const tier = ctx.rules.vehicles.mods.find((r) => r.requires === id && mods.includes(r.id));
  if (!tier) return null;
  const all = modsOf(ctx.data, ctx.rules.vehicles);
  return `remove ${(all.find((m) => m.id === tier.id) as VehicleMod).name} first`;
}

/** The special components paid for the rig's mod in this slot: as recorded, else its list count. */
function paidAt(ctx: WastesContext, w: WastesWorld, slot: number): number {
  const id = w.rig.mods[slot];
  return (
    w.rig.paid?.[slot] ??
    modsOf(ctx.data, ctx.rules.vehicles).find((m) => m.id === id)?.components ??
    0
  );
}

/** Takes the mod in this slot off the rig, with all that's kept about it. */
function takeOff(ctx: WastesContext, w: WastesWorld, at: number): void {
  const id = w.rig.mods[at] as string;
  const factory = factorySlots(w).has(at);
  if (w.rig.paid) w.rig.paid = w.rig.paid.filter((_, i) => i !== at);
  if (w.rig.seq) w.rig.seq = w.rig.seq.filter((_, i) => i !== at);
  w.rig.mods = w.rig.mods.filter((_, i) => i !== at);
  // A stripped factory mod is gone for good; one built again later needs upkeep.
  const drop = factory ? w.rig.factory.lastIndexOf(id) : -1;
  w.rig.factory = w.rig.factory.filter((_, i) => i !== drop);
  const kept = factorySlots(w);
  const built = w.rig.mods.some((m, i) => m === id && !kept.has(i));
  w.rig.backlog = Object.fromEntries(
    Object.entries(w.rig.backlog).filter(([k]) => k !== id || built),
  );
  // Fuel past a smaller tank is lost.
  w.rig.fuel = Math.min(w.rig.fuel, fittedTank(ctx, w));
}

/** Builds a mod onto the rig: pays, spends the components, and lays the rig up for the days. */
export function buildMod(
  ctx: WastesContext,
  w: WastesWorld,
  id: string,
  pay: Payment,
  rng: Rng,
): string | null {
  if (w.over) return 'the game is over';
  if (w.encounter) return 'deal with the encounter first';
  const offer = modOffers(ctx, w).find((o) => o.mod.id === id);
  if (!offer) return 'no such mod';
  if (offer.problem) return offer.problem;
  const unpaid =
    paymentProblem(siteHere(ctx, w) as WastesSite, pay) ?? payFor(ctx, w, offer.dollars, pay);
  if (unpaid) return unpaid;
  w.stash.components -= offer.components;
  w.rig.paid = [...w.rig.mods.map((_, i) => paidAt(ctx, w, i)), offer.components];
  const seq = nextSeq(w);
  w.rig.seq = [...w.rig.mods.map((_, i) => w.rig.seq?.[i] ?? 0), seq];
  w.rig.mods = [...w.rig.mods, id];
  addLog(
    w,
    `The crew rents the garage and builds ${offer.mod.name} onto the rig: ${offer.days} days, $${offer.dollars}.`,
  );
  const began = w.crew;
  for (let i = 0; i < offer.days; i++) passDay(ctx, w, rng);
  if (unfinished(w, began, { fix: offer.mod.fix, drive: offer.mod.drive }, offer.mod.name)) {
    takeOff(ctx, w, w.rig.mods.lastIndexOf(id));
    return null;
  }
  addLog(w, `Day ${w.day}. ${offer.mod.name} is done.`);
  return null;
}

/** Why this mod can't be stripped off now, or null. */
export function stripProblem(ctx: WastesContext, w: WastesWorld, id: string): string | null {
  const why = busy(w) ?? needsRig(w);
  if (why) return why;
  const at = w.rig.mods.lastIndexOf(id);
  if (at < 0) return 'the rig has no such mod';
  const rest = w.rig.mods.filter((_, i) => i !== at);
  const left = w.rig.ace ? [...rest, w.rig.ace.mod] : rest;
  const needed = neededBy(ctx, id, left);
  if (needed) return needed;
  const seats = seatsProblem(ctx, w, left);
  if (seats) return seats;
  const tools = vehicleStats(ctx.data, ctx.rules.vehicles, rigDesign(ctx, w)).services.includes(
    'tool-rack',
  );
  return garageHere(ctx, w) || tools ? null : 'it takes a garage or a Tool Rack';
}

/**
 * Strips a mod off the rig: a day's work (2.8.2) at a garage or with the rig's Tool Rack, which
 * serves as a makeshift workshop (3.9.2), giving back half the special components paid for it,
 * rounded up, and none for a factory mod (Sam's call). A tier the next one needs stays until
 * that one goes.
 */
export function removeMod(ctx: WastesContext, w: WastesWorld, id: string, rng: Rng): string | null {
  const why = stripProblem(ctx, w, id);
  if (why) return why;
  const at = w.rig.mods.lastIndexOf(id);
  const back = factorySlots(w).has(at) ? 0 : stripRefund(paidAt(ctx, w, at));
  takeOff(ctx, w, at);
  const mod = modsOf(ctx.data, ctx.rules.vehicles).find((m) => m.id === id);
  w.stash.components += back;
  addLog(w, `The crew spends the day stripping ${mod?.name ?? id} off the rig${savedText(back)}.`);
  passDay(ctx, w, rng);
  return null;
}
