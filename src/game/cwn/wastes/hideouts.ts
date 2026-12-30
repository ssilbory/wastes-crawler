// Raider camps on the map: leads, dusk, the rig kept out, sales (rules-adaptation.md).
import type {
  Drive,
  Hideout,
  Ride,
  Vehicle,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import { driveAt, salePrice } from '../../../rules/cwn/raids.ts';
import { hexKey, type Hex } from '../../../rules/hex.ts';
import { createRng } from '../../../rules/rng.ts';
import { findHideout } from '../crawl/hideout-site.ts';
import { passSteps } from './infection.ts';
import { viewOf } from './map.ts';
import { payFromStash, purseWorth } from './money.ts';
import { onFoot } from './party.ts';
import { busy, priceHere, siteHere } from './sites.ts';
import { addLog, type WastesContext } from './world.ts';

export type HideoutState = WastesWorld['hideouts'][string];

/** A camp's name mid-sentence: "the Rotfang camp". */
export const campName = (h: Pick<Hideout, 'name'>): string => h.name.replace(/^The /, 'the ');

/** A camp's state: as it was left, or untouched. */
export const hideoutState = (w: WastesWorld, h: Hideout): HideoutState =>
  w.hideouts[h.id] ?? { taken: false, defendersLeft: h.defenders, ran: false };

/** Whether a camp still has its vehicle: not driven off, and not wrecked. */
export const vehicleLeft = (s: HideoutState): boolean => !s.ran && !s.wrecked;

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

/** A camp's vehicle raid numbers: its own, or its map's depth's in its world (Vehicle raids). */
export function driveOf(ctx: WastesContext, h: Hideout): Drive {
  const { map } = findHideout(ctx, h.id) as NonNullable<ReturnType<typeof findHideout>>;
  const world = ctx.content.magicMaps.includes(map.id) ? 'magic' : 'plain';
  return h.drive ?? driveAt(ctx.content.raids.drive, world, map.depth);
}

/** How many defenders come out against vehicles driven in: those left, or no more than its limit. */
export const comingOut = (ctx: WastesContext, w: WastesWorld, h: Hideout): number =>
  Math.min(hideoutState(w, h).defendersLeft, driveOf(ctx, h).out ?? Infinity);

/** A camp's count as a lead tells it: within one, and off the same way each time. */
const told = (w: WastesWorld, h: Hideout, count: number): number =>
  Math.max(1, count + createRng(`${w.stockSeed}:${h.id}`).int(-1, 1));

/** About how many are left holding a camp. */
export const defendersTold = (w: WastesWorld, h: Hideout): number =>
  told(w, h, hideoutState(w, h).defendersLeft);

/** About how many come out against vehicles driven in, or null when everyone left does. */
export function comingTold(ctx: WastesContext, w: WastesWorld, h: Hideout): number | null {
  const out = comingOut(ctx, w, h);
  return out < hideoutState(w, h).defendersLeft ? told(w, h, out) : null;
}

/** The known camp on a hex that still holds out, or null. */
export const heldAt = (ctx: WastesContext, w: WastesWorld, hex: Hex): Hideout | null => {
  const h = hideoutAt(ctx, w, hex);
  return h && !hideoutState(w, h).taken ? h : null;
};

/**
 * Why travel can't take the rig onto a hex, or null: not into a known camp still held. A party's
 * kept vehicle can, and waits there while the party raids on foot.
 */
export function rigBarred(ctx: WastesContext, w: WastesWorld, hex: Hex): string | null {
  const h = onFoot(w) ? null : heldAt(ctx, w, hex);
  if (!h) return null;
  return `travel won’t take the rig into ${campName(h)}: park it and go on foot, or drive in from beside it`;
}

/** Why the party can't wait for dark here, or null. */
export function waitProblem(ctx: WastesContext, w: WastesWorld): string | null {
  const why = busy(w);
  if (why) return why;
  if (!heldAt(ctx, w, w.position)) return 'there’s no camp to watch here';
  if (w.away?.ride) return 'the party is in a vehicle: drive it to the rig, or leave it';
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

/** A vehicle's name mid-sentence: "car", but "APC". */
export function rideWord(ctx: WastesContext, ride: Pick<Ride, 'model'>): string {
  const name = rideName(ctx, ride);
  return name === name.toUpperCase() ? name : name.toLowerCase();
}

/** What a garage pays for a stolen vehicle. */
export function ridePrice(ctx: WastesContext, ride: Ride): number {
  const v = model(ctx, ride);
  return salePrice(v.cost, ctx.content.raids.salePercent, ride.hp, v.hp);
}
