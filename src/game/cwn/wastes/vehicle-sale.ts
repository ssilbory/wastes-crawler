// New vehicles for sale at a garage (docs/rules-adaptation.md, Chrome Wastes: Buying vehicles;
// vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 3.9.0): list price at the map's markup, bare,
// with full hit points and a full tank. One joins the kept vehicles with no driver, at once.
import type { Ride, WastesSite, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { overTow } from '../../../rules/cwn/convoy.ts';
import type { VehicleStats } from '../vehicles.ts';
import { fitStats, midSentence, modelOf } from './chassis.ts';
import { addRide, convoyTow, driven, driverProblem, fleetDaily, rigFleet } from './fleet.ts';
import { garageHere } from './garage.ts';
import { payFor, shortProblem, type Payment } from './money.ts';
import { needsRig, rigCrew } from './party.ts';
import { busy, paymentProblem, priceHere, siteHere } from './sites.ts';
import { addLog, type WastesContext } from './world.ts';

export interface VehicleOffer {
  /** The SRD model's id. */
  model: string;
  /** Its numbers, with nothing fitted. */
  stats: VehicleStats;
  /** Fuel units in its full tank. */
  fuel: number;
  dollars: number;
  /** Why the crew can't buy it now, or null. */
  problem: string | null;
  /** Whether buying it would leave the convoy unable to move, with no one free to drive it. */
  strands: boolean;
}

/** Why no vehicle can be bought here by the group being played, or null: it joins the rig. */
export const buyProblem = (ctx: WastesContext, w: WastesWorld): string | null =>
  busy(w) ?? (garageHere(ctx, w) ? needsRig(w) : 'that takes a garage');

const newRide = (model: string, stats: VehicleStats, fuel: number): Ride => ({
  model,
  hp: stats.hp,
  fuel,
  fault: false,
});

/**
 * Whether the convoy couldn't move once this vehicle joins it: more to tow than it can (Kept
 * vehicles), and no one who could take the new one's wheel without leaving another without a driver.
 */
function strandsConvoy(ctx: WastesContext, w: WastesWorld, ride: Ride): boolean {
  const after = { ...w };
  const { uid } = addRide(after, ride);
  const { towed, drivers } = convoyTow(after);
  if (overTow(towed, drivers) === 0) return false;
  const driving = new Set(rigFleet(w).flatMap((v) => (driven(v) ? [v.driver] : [])));
  return !rigCrew(w).some((o) => !driving.has(o.id) && !driverProblem(ctx, after, uid, o.id));
}

/** The vehicles the garage here sells, for this payment; none with no garage. */
export function vehicleOffers(ctx: WastesContext, w: WastesWorld, pay: Payment): VehicleOffer[] {
  if (!garageHere(ctx, w)) return [];
  const why = buyProblem(ctx, w) ?? paymentProblem(siteHere(ctx, w) as WastesSite, pay);
  return ctx.content.fleet.models.map((model) => {
    const stats = fitStats(ctx, { model, fittings: [], weapons: [], mods: [] });
    const fuel = fleetDaily(ctx, { model }) * stats.tankDays;
    const dollars = priceHere(ctx, w, modelOf(ctx, { model }).cost);
    const problem = why ?? shortProblem(ctx, w, dollars, pay);
    const strands = strandsConvoy(ctx, w, newRide(model, stats, fuel));
    return { model, stats, fuel, dollars, problem, strands };
  });
}

/** Buys a new vehicle at the garage here: the crew's newest, last in the fleet. */
export function buyVehicle(
  ctx: WastesContext,
  w: WastesWorld,
  model: string,
  pay: Payment,
): string | null {
  const why = buyProblem(ctx, w);
  if (why) return why;
  const offer = vehicleOffers(ctx, w, pay).find((o) => o.model === model);
  if (!offer) return 'the garage doesn’t sell that';
  const { dollars, stats, fuel } = offer;
  const unpaid = offer.problem ?? payFor(ctx, w, dollars, pay);
  if (unpaid) return unpaid;
  addRide(w, newRide(model, stats, fuel));
  const name = midSentence(stats.name);
  addLog(w, `The crew buys a new ${name} for $${dollars} in ${pay}. It has no driver yet.`);
  return null;
}
