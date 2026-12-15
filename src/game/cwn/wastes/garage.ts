// Building and stripping the rig's mods (vendor/cwn-srd/ 2.8.2 Crafting Mods, 3.9.4 Vehicle Mods,
// and the house chassis and engine tiers): at a rented garage for now (Sam's call, Garage), with
// the cost in dollars and special components, and the rig laid up while the crew works.
import type {
  Vehicle,
  VehicleMod,
  WastesSite,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import {
  canBuildMod,
  modBill,
  modBuildDays,
  modCost,
  stripRefund,
} from '../../../rules/cwn/mods.ts';
import { modTech } from '../gear-mods.ts';
import { modsOf } from '../vehicle-mods.ts';
import { vehicleStats } from '../vehicles.ts';
import type { Rng } from '../../../rules/rng.ts';
import { viewOf } from './map.ts';
import { payFor, type Payment } from './money.ts';
import { paymentProblem, siteHere } from './sites.ts';
import { passDay } from './day.ts';
import { addLog, factorySlots, rigDesign, fittedTank, type WastesContext } from './world.ts';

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
const garageHere = (ctx: WastesContext, w: WastesWorld) =>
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
  return modsOf(ctx.data, ctx.rules.vehicles).map((mod) => {
    const techs = w.crew.filter((o) => canBuildMod(modTech(o), mod));
    const assistant =
      techs.length > 0 && w.crew.filter((o) => o.skills.fix !== undefined).length > 1;
    const days = modBuildDays(mod, assistant, true);
    const tinker = Math.max(0, ...techs.map((o) => modTech(o).tinker));
    const bill = modBill(
      { dollars: modCost(base(ctx, w), mod.costPercent), components: mod.components },
      tinker,
    );
    const dollars = bill.dollars + (garage?.rentPerDay ?? 0) * days;
    const fit = vehicleStats(ctx.data, ctx.rules.vehicles, {
      ...rigDesign(ctx, w),
      mods: [...w.rig.mods, mod.id],
    }).problems;
    let problem: string | null = null;
    if (!garage) problem = 'there’s no garage here';
    else if (techs.length === 0)
      problem = `needs a tech with Fix-${mod.fix} and Drive-${mod.drive}`;
    else if (w.stash.components < bill.components)
      problem = `needs ${bill.components} special components`;
    else if (fit.length > 0) problem = fit[0] as string;
    return { mod, dollars, components: bill.components, days, problem };
  });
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
  w.rig.mods = [...w.rig.mods, id];
  addLog(
    w,
    `The crew rents the garage and builds ${offer.mod.name} onto the rig: ${offer.days} days, $${offer.dollars}.`,
  );
  for (let i = 0; i < offer.days; i++) passDay(ctx, w, rng);
  addLog(w, `Day ${w.day}. ${offer.mod.name} is done.`);
  return null;
}

/**
 * Strips a mod off the rig: a day's work (2.8.2) at a garage or with the rig's Tool Rack, which
 * serves as a makeshift workshop (3.9.2), giving back half the special components paid for it,
 * rounded up, and none for a factory mod (Sam's call). A tier the next one needs stays until
 * that one goes.
 */
export function removeMod(ctx: WastesContext, w: WastesWorld, id: string, rng: Rng): string | null {
  if (w.over) return 'the game is over';
  if (w.encounter) return 'deal with the encounter first';
  const at = w.rig.mods.lastIndexOf(id);
  if (at < 0) return 'the rig has no such mod';
  const rest = w.rig.mods.filter((_, i) => i !== at);
  const needed = ctx.rules.vehicles.mods.find((r) => r.requires === id && rest.includes(r.id));
  if (needed)
    return `remove ${(modsOf(ctx.data, ctx.rules.vehicles).find((m) => m.id === needed.id) as VehicleMod).name} first`;
  const tools = vehicleStats(ctx.data, ctx.rules.vehicles, rigDesign(ctx, w)).services.includes(
    'tool-rack',
  );
  if (!garageHere(ctx, w) && !tools) return 'it takes a garage or a Tool Rack';
  const factory = factorySlots(w).has(at);
  const back = factory ? 0 : stripRefund(paidAt(ctx, w, at));
  if (w.rig.paid) w.rig.paid = w.rig.paid.filter((_, i) => i !== at);
  w.rig.mods = rest;
  // A stripped factory mod is gone for good; one built again later needs upkeep.
  const drop = factory ? w.rig.factory.lastIndexOf(id) : -1;
  w.rig.factory = w.rig.factory.filter((_, i) => i !== drop);
  const kept = factorySlots(w);
  const built = rest.some((m, i) => m === id && !kept.has(i));
  w.rig.backlog = Object.fromEntries(
    Object.entries(w.rig.backlog).filter(([k]) => k !== id || built),
  );
  // Fuel past a smaller tank is lost.
  w.rig.fuel = Math.min(w.rig.fuel, fittedTank(ctx, w));
  const mod = modsOf(ctx.data, ctx.rules.vehicles).find((m) => m.id === id);
  w.stash.components += back;
  addLog(
    w,
    `The crew spends the day stripping ${mod?.name ?? id} off the rig${back > 0 ? `, saving ${back} special component${back > 1 ? 's' : ''}` : ''}.`,
  );
  passDay(ctx, w, rng);
  return null;
}
