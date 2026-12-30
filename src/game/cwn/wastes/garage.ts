// Building mods on the rig and kept vehicles (vendor/cwn-srd/ 2.8.2 Crafting Mods, 3.9.4 Vehicle
// Mods, and the house chassis and engine tiers): at a rented garage for now (Sam's call, Garage),
// with the cost in dollars and special components, and the vehicle laid up while the crew works.
import type { VehicleMod, WastesSite, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { modBuildDays, modCost } from '../../../rules/cwn/mods.ts';
import { modsOf } from '../vehicle-mods.ts';
import { vehicleStats } from '../vehicles.ts';
import type { Rng } from '../../../rules/rng.ts';
import {
  factorySlotsOf,
  fittedOf,
  fittedTankOf,
  hasVehicle,
  hostName,
  hostOf,
  hostStats,
  keptVehicle,
  loadoutOf,
  modelOf,
  type VehicleRef,
} from './chassis.ts';
import { fleetHere } from './fleet.ts';
import { viewOf } from './map.ts';
import { payFor, type Payment } from './money.ts';
import { busy, paymentProblem, siteHere } from './sites.ts';
import { seatsProblem } from './passengers.ts';
import { crewProblem, modCrew, unfinished } from './mod-crew.ts';
import { nextSeq } from './modded-gear.ts';
import { needsRig, pack, present } from './party.ts';
import { passDays } from './rig-fights.ts';
import { addLog, type WastesContext } from './world.ts';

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

/**
 * Why work on this vehicle can't be done by the group being played, or null: the rig needs everyone
 * back in it, and a kept vehicle must be with them.
 */
export function hostProblem(w: WastesWorld, ref: VehicleRef): string | null {
  if (ref === 'rig') return needsRig(w);
  const v = keptVehicle(w, ref);
  if (!v) return 'there’s no such vehicle';
  return fleetHere(w).includes(v) ? null : 'it’s with the rig: go back to it first';
}

/**
 * What each mod would cost and take at this garage, priced from the vehicle's list price (3.9.4).
 * The tech needs the mod's Fix and Drive; an assistant with Fix-0 halves the time, and the crew
 * works nothing else, halving it again (2.8.2). The best Tinker among the techs builds it, at
 * their price (1.6.1). It must fit the vehicle's Mass and Power with everything else on it.
 */
export function modOffers(ctx: WastesContext, w: WastesWorld, ref: VehicleRef = 'rig'): ModOffer[] {
  if (!hasVehicle(w, ref)) return [];
  const garage = garageHere(ctx, w);
  const parked = hostProblem(w, ref);
  const fitted = fittedOf(hostOf(w, ref));
  // cwn-check makes sure the stock rig is a real model, and a built one was checked when built.
  const base = modelOf(ctx, loadoutOf(ctx, w, ref)).cost;
  return modsOf(ctx.data, ctx.rules.vehicles).map((mod) => {
    const needs = { fix: mod.fix, drive: mod.drive };
    const crew = modCrew(w, needs, {
      dollars: modCost(base, mod.costPercent),
      components: mod.components,
    });
    const { bill } = crew;
    const days = modBuildDays(needs, crew.assistant, true);
    const dollars = bill.dollars + (garage?.rentPerDay ?? 0) * days;
    const problem = garage
      ? (parked ?? crewProblem(w, needs, crew) ?? fitProblem(ctx, w, [...fitted, mod.id], ref))
      : 'there’s no garage here';
    return { mod, dollars, components: bill.components, days, problem };
  });
}

/** What's wrong with a vehicle carrying these mods, or null. */
export const fitProblem = (
  ctx: WastesContext,
  w: WastesWorld,
  mods: string[],
  ref: VehicleRef = 'rig',
): string | null =>
  vehicleStats(ctx.data, ctx.rules.vehicles, { ...loadoutOf(ctx, w, ref), mods }).problems[0] ??
  null;

/** The next tier among these mods that needs this one under it, in words, or null. */
export function neededBy(ctx: WastesContext, id: string, mods: readonly string[]): string | null {
  const tier = ctx.rules.vehicles.mods.find((r) => r.requires === id && mods.includes(r.id));
  if (!tier) return null;
  const all = modsOf(ctx.data, ctx.rules.vehicles);
  return `remove ${(all.find((m) => m.id === tier.id) as VehicleMod).name} first`;
}

/** The special components paid for a vehicle's mod in this slot: as recorded, else its list count. */
export function paidAt(
  ctx: WastesContext,
  w: WastesWorld,
  slot: number,
  ref: VehicleRef = 'rig',
): number {
  const h = hostOf(w, ref);
  const id = h.mods[slot];
  return (
    h.paid?.[slot] ?? modsOf(ctx.data, ctx.rules.vehicles).find((m) => m.id === id)?.components ?? 0
  );
}

/** Keeps a vehicle's hit points and fuel within what it holds as fitted now. */
export function clampHost(ctx: WastesContext, w: WastesWorld, ref: VehicleRef): void {
  const h = hostOf(w, ref);
  h.hp = Math.min(h.hp, hostStats(ctx, w, ref, fittedOf(h)).hp);
  h.fuel = Math.min(h.fuel, fittedTankOf(ctx, w, ref));
}

/** Takes the mod in this slot off a vehicle, with all that's kept about it. */
export function takeOff(
  ctx: WastesContext,
  w: WastesWorld,
  at: number,
  ref: VehicleRef = 'rig',
): void {
  const h = hostOf(w, ref);
  const id = h.mods[at] as string;
  const factory = factorySlotsOf(h).has(at);
  if (h.paid) h.paid = h.paid.filter((_, i) => i !== at);
  if (h.seq) h.seq = h.seq.filter((_, i) => i !== at);
  h.mods = h.mods.filter((_, i) => i !== at);
  // A stripped factory mod is gone for good; one built again later needs upkeep.
  const drop = factory ? h.factory.lastIndexOf(id) : -1;
  h.factory = h.factory.filter((_, i) => i !== drop);
  const kept = factorySlotsOf(h);
  const built = h.mods.some((m, i) => m === id && !kept.has(i));
  h.backlog = Object.fromEntries(Object.entries(h.backlog).filter(([k]) => k !== id || built));
  // Hit points and fuel past what it now holds are lost.
  clampHost(ctx, w, ref);
}

/** Says, after a build's days, that the vehicle was lost with its party; true if so. */
export function vehicleGone(w: WastesWorld, ref: VehicleRef, on: string): boolean {
  if (hasVehicle(w, ref)) return false;
  addLog(w, `Day ${w.day}. The work is lost with ${on}.`);
  return true;
}

/** Builds a mod onto a vehicle: pays, spends the components, and lays it up for the days. */
export function buildMod(
  ctx: WastesContext,
  w: WastesWorld,
  id: string,
  pay: Payment,
  rng: Rng,
  ref: VehicleRef = 'rig',
): string | null {
  if (w.over) return 'the game is over';
  if (w.encounter) return 'deal with the encounter first';
  if (!hasVehicle(w, ref)) return 'there’s no such vehicle';
  const offer = modOffers(ctx, w, ref).find((o) => o.mod.id === id);
  if (!offer) return 'no such mod';
  if (offer.problem) return offer.problem;
  const unpaid =
    paymentProblem(siteHere(ctx, w) as WastesSite, pay) ?? payFor(ctx, w, offer.dollars, pay);
  if (unpaid) return unpaid;
  pack(w).components -= offer.components;
  const h = hostOf(w, ref);
  h.paid = [...h.mods.map((_, i) => paidAt(ctx, w, i, ref)), offer.components];
  const seq = nextSeq(w);
  h.seq = [...h.mods.map((_, i) => h.seq?.[i] ?? 0), seq];
  h.mods = [...h.mods, id];
  // Ultralight Components lower a vehicle's maximum hit points (3.9.4).
  clampHost(ctx, w, ref);
  const on = hostName(ctx, w, ref);
  addLog(
    w,
    `The crew rents the garage and builds ${offer.mod.name} onto ${on}: ${offer.days} days, $${offer.dollars}.`,
  );
  const began = present(w);
  passDays(ctx, w, rng, offer.days);
  if (vehicleGone(w, ref, on)) return null;
  if (unfinished(w, began, { fix: offer.mod.fix, drive: offer.mod.drive }, offer.mod.name)) {
    takeOff(ctx, w, hostOf(w, ref).mods.lastIndexOf(id), ref);
    return null;
  }
  addLog(w, `Day ${w.day}. ${offer.mod.name} is done.`);
  return null;
}

/**
 * Whether a garage or a Tool Rack can work on a vehicle here: its own rack, or the rig's while it's
 * with the rig (3.9.2: a makeshift workshop).
 */
export function toolsReach(ctx: WastesContext, w: WastesWorld, ref: VehicleRef): boolean {
  const rack = (r: VehicleRef) =>
    vehicleStats(ctx.data, ctx.rules.vehicles, loadoutOf(ctx, w, r)).services.includes('tool-rack');
  return garageHere(ctx, w) !== null || rack(ref) || (!w.away && rack('rig'));
}

/** Why this mod can't be stripped off a vehicle now, or null. */
export function rigStripProblem(
  ctx: WastesContext,
  w: WastesWorld,
  id: string,
  ref: VehicleRef = 'rig',
): string | null {
  const why = busy(w) ?? hostProblem(w, ref);
  if (why) return why;
  const h = hostOf(w, ref);
  const at = h.mods.lastIndexOf(id);
  if (at < 0) return `${hostName(ctx, w, ref)} has no such mod`;
  const rest = h.mods.filter((_, i) => i !== at);
  const left = h.ace ? [...rest, h.ace.mod] : rest;
  const needed = neededBy(ctx, id, left);
  if (needed) return needed;
  const seats = seatsProblem(ctx, w, left, ref);
  if (seats) return seats;
  return toolsReach(ctx, w, ref) ? null : 'it takes a garage or a Tool Rack';
}
