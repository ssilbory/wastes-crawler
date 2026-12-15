// Where the rig stands and what's on offer there (Sam's calls, docs/rules-adaptation.md, Chrome
// Wastes: Settlements, Prices).
import type { WastesSite, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { markedUp } from '../../../rules/cwn/settlements.ts';
import { codesmithOpened } from '../jobs/content.ts';
import { viewOf } from './map.ts';
import type { Payment } from './money.ts';
import type { WastesContext } from './world.ts';

/** Settlement changes belong to this campaign. The authored map is shared between saves. */
export function siteAt(
  ctx: WastesContext,
  w: WastesWorld,
  hex: WastesWorld['position'],
): WastesSite | null {
  const site = viewOf(ctx.content, w.map).site(hex);
  if (!site || (site.hiddenUntil !== undefined && !w.ladder.beaten.includes(site.hiddenUntil)))
    return null;
  // Transit records opens a standard codesmith (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt, 4.3.1).
  if (codesmithOpened(ctx.jobs, w, site.id))
    return { ...site, services: { ...site.services, codesmith: true } };
  return site;
}

export function siteHere(ctx: WastesContext, w: WastesWorld): WastesSite | null {
  return siteAt(ctx, w, w.position);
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
