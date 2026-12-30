// A garage's work on kept vehicles (docs/rules-adaptation.md, Chrome Wastes: Kept vehicles, Stolen
// vehicles): repairing hit points (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 3.9.1, at the
// house price, free with an Ace Driver or Roamer), mending the fault, and buying the vehicle.
import type {
  FleetVehicle,
  Operator,
  WastesSite,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import { scrounger } from './care.ts';
import { mendBill, repairBill } from '../../../rules/cwn/convoy.ts';
import { salePrice } from '../../../rules/cwn/raids.ts';
import { fittedOf, hostStats } from './chassis.ts';
import { fleetHere, fleetStats, modelOf, theVehicle } from './fleet.ts';
import { garageHere } from './garage.ts';
import { payFor, type Payment } from './money.ts';
import { gain, present } from './party.ts';
import { busy, paymentProblem, priceHere, siteHere } from './sites.ts';
import { addLog, type WastesContext } from './world.ts';

/** 3.9.1: the Ace Driver or Roamer with the group, who scrounges the parts for free, if any. */
const scrounging = (w: WastesWorld): Operator | undefined => present(w).find(scrounger);

/** What a garage here asks to bring a vehicle back to full hit points: nothing with a scrounger. */
export const repairPrice = (ctx: WastesContext, w: WastesWorld, v: FleetVehicle): number =>
  scrounging(w)
    ? 0
    : priceHere(ctx, w, repairBill(fleetStats(ctx, w, v).hp - v.hp, ctx.content.fleet.repairPerHp));

/** What a garage here asks to mend the fault. */
export const mendPrice = (ctx: WastesContext, w: WastesWorld, v: FleetVehicle): number =>
  priceHere(ctx, w, mendBill(modelOf(ctx, v).cost, ctx.content.fleet.mendPercent));

/** Why a garage can't work on this vehicle now, or null: it must be here, at a garage. */
function garageProblem(ctx: WastesContext, w: WastesWorld, uid: string): string | null {
  const why = busy(w);
  if (why) return why;
  if (!w.fleet.some((v) => v.uid === uid)) return 'there’s no such vehicle';
  if (!fleetHere(w).some((v) => v.uid === uid)) return 'it’s with the rig: go back to it first';
  return garageHere(ctx, w) ? null : 'that takes a garage';
}

const kept = (w: WastesWorld, uid: string) => w.fleet.find((v) => v.uid === uid) as FleetVehicle;

/** Why this vehicle can't be repaired now, or null. */
export function repairProblem(ctx: WastesContext, w: WastesWorld, uid: string): string | null {
  const why = garageProblem(ctx, w, uid);
  if (why) return why;
  const v = kept(w, uid);
  return v.hp < fleetStats(ctx, w, v).hp ? null : `${theVehicle(ctx, v)} has no damage`;
}

/** Why this vehicle's fault can't be mended now, or null. */
export function mendProblem(ctx: WastesContext, w: WastesWorld, uid: string): string | null {
  const why = garageProblem(ctx, w, uid);
  if (why) return why;
  const v = kept(w, uid);
  return v.fault ? null : `${theVehicle(ctx, v)} has no fault`;
}

/** Pays the garage here for a job, or says why the crew can't. */
const payGarage = (ctx: WastesContext, w: WastesWorld, dollars: number, pay: Payment) =>
  paymentProblem(siteHere(ctx, w) as WastesSite, pay) ?? payFor(ctx, w, dollars, pay);

/** The garage brings a vehicle back to full hit points, a disabled one too. */
export function repairVehicle(
  ctx: WastesContext,
  w: WastesWorld,
  uid: string,
  pay: Payment,
): string | null {
  const why = repairProblem(ctx, w, uid);
  if (why) return why;
  const v = kept(w, uid);
  const free = scrounging(w);
  if (free) {
    v.hp = fleetStats(ctx, w, v).hp;
    addLog(w, `The garage repairs ${theVehicle(ctx, v)} with parts ${free.name} scrounges.`);
    return null;
  }
  const dollars = repairPrice(ctx, w, v);
  const unpaid = payGarage(ctx, w, dollars, pay);
  if (unpaid) return unpaid;
  v.hp = fleetStats(ctx, w, v).hp;
  addLog(w, `The garage repairs ${theVehicle(ctx, v)} for $${dollars} in ${pay}.`);
  return null;
}

/** The garage mends a vehicle's fault: it burns fuel at its size's rate again. */
export function mendVehicle(
  ctx: WastesContext,
  w: WastesWorld,
  uid: string,
  pay: Payment,
): string | null {
  const why = mendProblem(ctx, w, uid);
  if (why) return why;
  const v = kept(w, uid);
  const dollars = mendPrice(ctx, w, v);
  const unpaid = payGarage(ctx, w, dollars, pay);
  if (unpaid) return unpaid;
  v.fault = false;
  addLog(w, `The garage mends the fault in ${theVehicle(ctx, v)} for $${dollars} in ${pay}.`);
  return null;
}

/** Why this vehicle can't be sold now, or null: a disabled one is worth nothing as it is. */
export function saleProblem(ctx: WastesContext, w: WastesWorld, uid: string): string | null {
  const why = garageProblem(ctx, w, uid);
  if (why) return why;
  const v = kept(w, uid);
  return v.hp > 0 ? null : `${theVehicle(ctx, v)} is disabled: repair it first, or leave it behind`;
}

/**
 * What a garage pays for a kept vehicle: a share of its list price, by its hit points out of all
 * it can have with its mods. The mods themselves add nothing.
 */
export const fleetPrice = (ctx: WastesContext, w: WastesWorld, v: FleetVehicle): number =>
  salePrice(
    modelOf(ctx, v).cost,
    ctx.content.raids.salePercent,
    v.hp,
    hostStats(ctx, w, v.uid, fittedOf(v)).hp,
  );

/** Sells a kept vehicle at the garage here, for scrap and the rest in bullets. */
export function sellVehicle(ctx: WastesContext, w: WastesWorld, uid: string): string | null {
  const why = saleProblem(ctx, w, uid);
  if (why) return why;
  const v = kept(w, uid);
  const price = fleetPrice(ctx, w, v);
  const { currency } = ctx.content;
  const scrap = Math.floor(price / currency.scrap);
  const bullets = Math.floor((price - scrap * currency.scrap) / currency.bullet);
  w.fleet = w.fleet.filter((x) => x.uid !== uid);
  if (w.away?.vehicle === uid) w.away.vehicle = null;
  gain(w, 'scrap', scrap);
  gain(w, 'bullets', bullets);
  addLog(w, `The garage buys ${theVehicle(ctx, v)} for $${price}.`);
  return null;
}
