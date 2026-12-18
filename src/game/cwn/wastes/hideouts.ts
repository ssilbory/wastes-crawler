// Raider camps on the map (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Raider camps):
// leads bought in town, the camps they show, waiting for dark beside one, keeping the rig off one,
// and selling a vehicle stolen from one at a garage.
import type { Hideout, Ride, Vehicle, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { salePrice } from '../../../rules/cwn/raids.ts';
import { hexKey, type Hex } from '../../../rules/hex.ts';
import { createRng } from '../../../rules/rng.ts';
import { garageHere } from './garage.ts';
import { passSteps } from './infection.ts';
import { viewOf } from './map.ts';
import { payFromStash, purseWorth } from './money.ts';
import { needsRig, onFoot } from './party.ts';
import { busy, priceHere, siteHere } from './sites.ts';
import { addLog, type WastesContext } from './world.ts';

export type HideoutState = WastesWorld['hideouts'][string];

/** A camp's name mid-sentence: "the Rotfang camp". */
export const campName = (h: Pick<Hideout, 'name'>): string => h.name.replace(/^The /, 'the ');

/** A camp's state: as it was left, or untouched. */
export const hideoutState = (w: WastesWorld, h: Hideout): HideoutState =>
  w.hideouts[h.id] ?? { taken: false, defendersLeft: h.defenders, ran: false };

/** The camps on the map the crew is on. */
export const hideoutsHere = (ctx: WastesContext, w: WastesWorld): Hideout[] =>
  viewOf(ctx.content, w.map).map.hideouts;

/** The camps on this map whose lead the crew has bought. */
export const knownHideouts = (ctx: WastesContext, w: WastesWorld): Hideout[] =>
  hideoutsHere(ctx, w).filter((h) => w.leads.includes(h.id));

/** The known camp on a hex, or null. */
export const hideoutAt = (ctx: WastesContext, w: WastesWorld, hex: Hex): Hideout | null =>
  knownHideouts(ctx, w).find((h) => h.col === hex.col && h.row === hex.row) ?? null;

/** What a lead costs here: its price at the map's markup. */
export const leadPrice = (ctx: WastesContext, w: WastesWorld, h: Hideout): number =>
  priceHere(ctx, w, h.lead);

/** The leads a town or gate sells: every camp on its map. */
export function leadsForSale(ctx: WastesContext, w: WastesWorld): Hideout[] {
  const site = siteHere(ctx, w);
  return site && site.kind !== 'crawl' ? hideoutsHere(ctx, w) : [];
}

/** Why the crew can't buy this lead now, or null. */
export function leadProblem(ctx: WastesContext, w: WastesWorld, id: string): string | null {
  const why = busy(w);
  if (why) return why;
  const h = leadsForSale(ctx, w).find((x) => x.id === id);
  if (!h) return 'no one here knows of that camp';
  if (w.leads.includes(id)) return 'the crew already knows where it is';
  const price = leadPrice(ctx, w, h);
  const worth = purseWorth(ctx, w);
  return worth < price ? `that’s $${price}, and the crew holds $${worth}` : null;
}

/** Buys a lead with bullets and then scrap, as wages are paid: the camp shows on the map. */
export function buyLead(ctx: WastesContext, w: WastesWorld, id: string): string | null {
  const why = leadProblem(ctx, w, id);
  if (why) return why;
  const h = hideoutsHere(ctx, w).find((x) => x.id === id) as Hideout;
  const price = leadPrice(ctx, w, h);
  payFromStash(ctx, w, price);
  w.leads = [...w.leads, id];
  addLog(w, `For $${price}, the crew learns where ${campName(h)} is: ${hexKey(h)}.`);
  return null;
}

/** About how many hold a camp, as its lead tells it: within one of the truth, the same each time. */
export function defendersTold(w: WastesWorld, h: Hideout): number {
  const off = createRng(`${w.stockSeed}:${h.id}`).int(-1, 1);
  return Math.max(1, h.defenders + off);
}

/** Why the rig can't be driven onto a hex, or null: it can't drive into a known camp. */
export function rigBarred(ctx: WastesContext, w: WastesWorld, hex: Hex): string | null {
  const h = hideoutAt(ctx, w, hex);
  return h ? `the rig can’t drive into ${campName(h)}: park it and go on foot` : null;
}

/** Why the party can't wait for dark here, or null. */
export function waitProblem(ctx: WastesContext, w: WastesWorld): string | null {
  const why = busy(w);
  if (why) return why;
  const h = hideoutAt(ctx, w, w.position);
  if (!h || hideoutState(w, h).taken) return 'there’s no camp to watch here';
  if (!onFoot(w)) return 'the rig can’t wait here unseen: park it and go on foot';
  return w.steps >= ctx.content.raids.nightStep ? 'it’s already dark' : null;
}

/** Waits beside a camp until dusk (Sam's call, 2026-12-18): free, and nothing comes. */
export function waitForDark(ctx: WastesContext, w: WastesWorld): string | null {
  const why = waitProblem(ctx, w);
  if (why) return why;
  passSteps(ctx, w, ctx.content.raids.nightStep - w.steps);
  addLog(w, 'The party lies low and waits for dark.');
  return null;
}

const model = (ctx: WastesContext, ride: Pick<Ride, 'model'>): Vehicle =>
  ctx.data.vehicles.find((v) => v.id === ride.model) as Vehicle;

/** A stolen vehicle's SRD name. */
export const rideName = (ctx: WastesContext, ride: Pick<Ride, 'model'>): string =>
  model(ctx, ride).name;

/** What a garage pays for a stolen vehicle. */
export function ridePrice(ctx: WastesContext, ride: Ride): number {
  const v = model(ctx, ride);
  return salePrice(v.cost, ctx.content.raids.salePercent, ride.hp, v.hp);
}

/** Why this stolen vehicle can't be sold now, or null. */
export function saleProblem(ctx: WastesContext, w: WastesWorld, index: number): string | null {
  const why = busy(w) ?? needsRig(w);
  if (why) return why;
  if (!w.stash.vehicles[index]) return 'there’s no such vehicle at the rig';
  return garageHere(ctx, w) ? null : 'a garage buys it';
}

/** Sells a stolen vehicle at the garage here, for scrap and the rest in bullets. */
export function sellVehicle(ctx: WastesContext, w: WastesWorld, index: number): string | null {
  const why = saleProblem(ctx, w, index);
  if (why) return why;
  const ride = w.stash.vehicles[index] as Ride;
  const price = ridePrice(ctx, ride);
  const scrap = Math.floor(price / ctx.content.currency.scrap);
  const bullets = Math.floor(
    (price - scrap * ctx.content.currency.scrap) / ctx.content.currency.bullet,
  );
  w.stash.vehicles = w.stash.vehicles.filter((_, i) => i !== index);
  w.stash.scrap += scrap;
  w.stash.bullets += bullets;
  addLog(w, `The garage buys the ${rideName(ctx, ride).toLowerCase()} for $${price}.`);
  return null;
}
