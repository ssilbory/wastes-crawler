// Where the rig stands and what's on offer there (Sam's calls, docs/rules-adaptation.md, Chrome
// Wastes: Settlements, Prices).
import type { WastesSite, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { markedUp } from '../../../rules/cwn/settlements.ts';
import { viewOf } from './map.ts';
import type { Payment } from './money.ts';
import type { WastesContext } from './world.ts';

/** The site where the rig stands, unless the boss ladder still hides it. */
export function siteHere(ctx: WastesContext, w: WastesWorld): WastesSite | null {
  const site = viewOf(ctx.content, w.map).site(w.position);
  return site && (site.hiddenUntil === undefined || w.ladder.beaten.includes(site.hiddenUntil))
    ? site
    : null;
}

/** An SRD price here: the map's markup on top. */
export const priceHere = (ctx: WastesContext, w: WastesWorld, price: number): number =>
  markedUp(price, viewOf(ctx.content, w.map).map.markup);

/** Credits only change hands at the city's own trading posts (Sam's call, Currency). */
export function paymentProblem(site: WastesSite, pay: Payment): string | null {
  return pay === 'credits' && !site.services.credits ? 'credits are no good out here' : null;
}

/** Why the crew can't trade or see a doc now, or null. */
export function busy(w: WastesWorld): string | null {
  if (w.over) return 'the game is over';
  if (w.crawl) return 'the crew is inside a site';
  return w.encounter ? 'deal with the encounter first' : null;
}
