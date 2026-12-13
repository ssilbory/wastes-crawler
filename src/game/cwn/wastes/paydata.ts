// Selling paydata and buying remote links (Sam's calls, docs/rules-adaptation.md, Chrome Wastes:
// Networks, Remote links): datafiles copied out of networks sell at half their worth for bullets
// or scrap at any trade post, or in full for credits where credits are taken; codesmiths sell
// remote link kits.
import type { Operator, WastesSite, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { sellPrice } from '../../../rules/cwn/settlements.ts';
import { revealContractSource } from './contract.ts';
import { payFor, type Payment } from './money.ts';
import { busy, paymentProblem, priceHere, siteHere } from './sites.ts';
import { addLog, replaceOperator, type WastesContext } from './world.ts';

/** A local recovery job using the existing Copy File action (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt, 4.2.6). */
export function acceptContract(ctx: WastesContext, w: WastesWorld): string | null {
  const problem = busy(w);
  if (problem) return problem;
  const job = ctx.content.contract;
  if (siteHere(ctx, w)?.id !== job.issuer) return 'Visit the issuing settlement.';
  if (w.contract !== 'available') return 'This contract has already been accepted.';
  w.contract = 'active';
  revealContractSource(ctx.content, w);
  addLog(w, `The crew accepts ${job.name}.`);
  return null;
}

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
  const data = w.stash.paydata[index];
  if (!data) return 'no such paydata';
  if (take === 'credits') {
    if (!site?.services.credits) return 'credits are only paid at a city gate';
    const holder = (w.crew.find((o) => o.id === data.holder) ?? w.crew[0]) as Operator;
    replaceOperator(w, holder.id, (o) => ({ ...o, cash: o.cash + data.value }));
    addLog(w, `The crew sells paydata at ${site.name} for $${data.value} in credits.`);
  } else {
    if (!site?.services.trade) return 'paydata is sold at trade posts';
    const dollars = sellPrice(data.value, ctx.networks.rules.sellPercent);
    const got = Math.floor(dollars / ctx.content.currency[take === 'bullets' ? 'bullet' : 'scrap']);
    w.stash[take] += got;
    addLog(w, `The crew sells paydata at ${site.name} for ${got} ${take}.`);
  }
  const job = ctx.content.contract;
  if (
    w.contract === 'active' &&
    data.site === job.source &&
    site?.id === job.issuer &&
    take === 'credits'
  ) {
    w.contract = 'completed';
    addLog(w, `${job.name}: ${job.completion}`);
  }
  w.stash.paydata = w.stash.paydata.filter((_, i) => i !== index);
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
  w.stash.remoteLinks += 1;
  addLog(w, `The crew buys a remote link kit for $${price}.`);
  return null;
}
