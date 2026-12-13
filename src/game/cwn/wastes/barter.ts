// Bartering for fuel (Sam's call, docs/rules-adaptation.md, Chrome Wastes: Fuel): every trade post
// trades a little fuel for scrap each day, pump or not, dearer than a pump's price.
import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { fuelPrice, fuelSpace, storeFuel } from './fuel.ts';
import { payFor } from './money.ts';
import { busy, siteHere } from './sites.ts';
import { addLog, type WastesContext } from './world.ts';

/** The trade post here that barters fuel, if there is one. */
function barterPost(ctx: WastesContext, w: WastesWorld) {
  const site = siteHere(ctx, w);
  return site && site.kind !== 'crawl' && site.services.trade ? site : null;
}

/** Units already bartered at this site today. */
function tradedToday(w: WastesWorld, site: string): number {
  const b = w.bartered;
  return b && b.day === w.day ? (b.units[site] ?? 0) : 0;
}

/** Units the post here will still trade today and the rig can hold, or null with no such post. */
export function barterLeft(ctx: WastesContext, w: WastesWorld): number | null {
  const site = barterPost(ctx, w);
  if (!site) return null;
  const room = fuelSpace(ctx, w);
  const allowed = ctx.content.fuel.barter.unitsPerDay - tradedToday(w, site.id);
  const left = Math.max(0, Math.min(allowed, room.fuel + room.spare));
  return Math.round(left * 1e9) / 1e9;
}

/** Units to one decimal, rounded down so the shown amount is always tradeable. */
function tenthsDown(units: number): string {
  return (Math.floor(units * 10 + 1e-6) / 10).toFixed(1);
}

/** Scrap that many units cost here: the local fuel price, times the barter markup, in scrap. */
export function barterScrap(ctx: WastesContext, w: WastesWorld, units: number): number {
  const dollars = fuelPrice(ctx, w, units) * ctx.content.fuel.barter.priceTimes;
  return Math.ceil(dollars / ctx.content.currency.scrap);
}

/** Trades scrap for fuel, filling the tank before the jerrycans as purchases do. */
export function barterFuel(ctx: WastesContext, w: WastesWorld, units: number): string | null {
  const stop = busy(w);
  if (stop) return stop;
  const site = barterPost(ctx, w);
  if (!site) return 'no one here trades fuel';
  if (!Number.isFinite(units) || units <= 0) return 'enter a positive amount of fuel';
  const room = fuelSpace(ctx, w);
  if (room.fuel + room.spare <= 1e-9) return 'the tank and the jerrycans are full';
  const left = barterLeft(ctx, w) as number;
  if (left <= 1e-9) return 'they won’t trade more fuel today';
  if (units > left + 1e-9) return `they’ll trade ${tenthsDown(left)} units at most`;
  const amount = Math.min(units, left);
  const scrap = barterScrap(ctx, w, amount);
  const unpaid = payFor(ctx, w, scrap * ctx.content.currency.scrap, 'scrap');
  if (unpaid) return unpaid;
  storeFuel(ctx, w, amount, 'fuel');
  const today = w.bartered?.day === w.day ? w.bartered.units : {};
  w.bartered = { day: w.day, units: { ...today, [site.id]: tradedToday(w, site.id) + amount } };
  addLog(w, `The crew trades ${scrap} scrap for ${amount} fuel at ${site.name}.`);
  return null;
}
