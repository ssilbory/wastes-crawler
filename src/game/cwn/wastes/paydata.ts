// Selling paydata and buying remote links (Sam's calls, docs/rules-adaptation.md, Chrome Wastes:
// Networks, Remote links): datafiles copied out of networks sell at half their worth for bullets
// or scrap at any trade post, or in full for credits where credits are taken; codesmiths sell
// remote link kits.
import type { Operator, WastesSite, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { sellPrice } from '../../../rules/cwn/settlements.ts';
import { fileSold } from '../jobs/progress.ts';
import { payFor, type Payment } from './money.ts';
import { busy, paymentProblem, priceHere, siteHere } from './sites.ts';
import { gain, pack, present } from './party.ts';
import { addLog, replaceOperator, type WastesContext } from './world.ts';

/** Sells one piece of paydata the crew carries. */
export function sellPaydata(
  ctx: WastesContext,
  w: WastesWorld,
  index: number,
  take: Payment,
): string | null {
  const why = busy(w);
  if (why) return why;
  const site = siteHere(ctx, w);
  const goods = pack(w);
  const data = goods.paydata[index];
  if (!data) return 'no such paydata';
  if (take === 'credits') {
    if (!site?.services.credits) return 'credits are only paid at a city gate';
    const crew = present(w);
    const holder = (crew.find((o) => o.id === data.holder) ?? crew[0]) as Operator;
    replaceOperator(w, holder.id, (o) => ({ ...o, cash: o.cash + data.value }));
    addLog(w, `The crew sells paydata at ${site.name} for $${data.value} in credits.`);
  } else {
    if (!site?.services.trade) return 'paydata is sold at trade posts';
    const dollars = sellPrice(data.value, ctx.networks.rules.sellPercent);
    const got = Math.floor(dollars / ctx.content.currency[take === 'bullets' ? 'bullet' : 'scrap']);
    gain(w, take, got);
    addLog(w, `The crew sells paydata at ${site.name} for ${got} ${take}.`);
  }
  if (take === 'credits') fileSold(ctx, w, data.site, site?.id);
  goods.paydata = goods.paydata.filter((_, i) => i !== index);
  return null;
}

/** Buys a remote link kit from the codesmith here. */
export function buyRemoteLink(ctx: WastesContext, w: WastesWorld, pay: Payment): string | null {
  const why = busy(w);
  if (why) return why;
  const site = siteHere(ctx, w);
  if (!site?.services.codesmith) return 'there’s no codesmith here';
  const price = priceHere(ctx, w, ctx.networks.rules.remoteLinkCost);
  const unpaid = paymentProblem(site as WastesSite, pay) ?? payFor(ctx, w, price, pay);
  if (unpaid) return unpaid;
  pack(w).remoteLinks += 1;
  addLog(w, `The crew buys a remote link kit for $${price}.`);
  return null;
}
