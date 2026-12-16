// Magic for sale (Sam's calls, docs/rules-adaptation.md, Chrome Wastes magic items): trade posts
// in the far wastes shelve a few magic items a week in games with magic on, named by the seller,
// at the house prices with the map's markup; any trade post buys magic and grimoires at the usual
// share of the price.
import type { WastesSite, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { sellPrice } from '../../../rules/cwn/settlements.ts';
import { itemOf } from './links.ts';
import { itemLabel, stow, stowGrimoire } from './magic-items.ts';
import { learnableSpells } from '../magic.ts';
import { stockRng } from './market.ts';
import { payFor, type Payment } from './money.ts';
import { busy, paymentProblem, priceHere, siteHere } from './sites.ts';
import { gain, pack } from './party.ts';
import { addLog, type WastesContext } from './world.ts';

const GRIMOIRE = 'grimoire:';

export type MagicGoods = { id: string; name: string; price: number };

/** The magic on the shelf here this week. */
export function magicStock(ctx: WastesContext, w: WastesWorld): MagicGoods[] {
  const site = siteHere(ctx, w);
  const t = ctx.rules.magic.treasure;
  if (!w.magic || !site?.services.trade) return [];
  // A site stands on the map the crew is on.
  const markup = (ctx.content.maps.find((m) => m.id === w.map) as { markup: number }).markup;
  if (markup < t.market.minMarkup) return [];
  const rng = stockRng(ctx, w, site, 'magic');
  const left = [...t.items];
  const out: MagicGoods[] = [];
  while (out.length < t.market.count && left.length > 0) {
    const item = left.splice(rng.int(0, left.length - 1), 1)[0] as (typeof left)[number];
    out.push({ id: item.id, name: item.name, price: priceHere(ctx, w, item.price) });
  }
  // And a grimoire of one spell a mage could learn.
  const spells = learnableSpells(ctx.data, ctx.rules);
  const spell = spells[rng.int(0, spells.length - 1)] as (typeof spells)[number];
  out.push({
    id: `${GRIMOIRE}${spell.id}`,
    name: `Grimoire of ${spell.name}`,
    price: priceHere(ctx, w, t.grimoire.price),
  });
  return out;
}

/** Buys a magic item off the shelf into the stash, known by its name. */
export function buyMagic(
  ctx: WastesContext,
  w: WastesWorld,
  id: string,
  pay: Payment,
): string | null {
  const why = busy(w);
  if (why) return why;
  const goods = magicStock(ctx, w).find((g) => g.id === id);
  if (!goods) return 'that isn’t on the shelf';
  const site = siteHere(ctx, w) as WastesSite;
  const unpaid = paymentProblem(site, pay) ?? payFor(ctx, w, goods.price, pay);
  if (unpaid) return unpaid;
  if (id.startsWith(GRIMOIRE)) stowGrimoire(w, id.slice(GRIMOIRE.length));
  else stow(ctx, w, id, true);
  addLog(w, `The crew buys ${goods.name} at ${site.name} for $${goods.price} in ${pay}.`);
  return null;
}

/** What a magic item or grimoire fetches: the usual share of its house price, unknown or not. */
export function magicWorth(ctx: WastesContext, uid: string, w: WastesWorld): number {
  const m = pack(w).magic.find((x) => x.uid === uid);
  const t = ctx.rules.magic.treasure;
  const price = m ? (itemOf(ctx, m.item)?.price ?? 0) : t.grimoire.price;
  return sellPrice(price, ctx.content.market.sellPercent);
}

/** Sells an unlinked magic item or a grimoire to the trade post, for bullets or scrap. */
export function sellMagic(
  ctx: WastesContext,
  w: WastesWorld,
  uid: string,
  take: 'bullets' | 'scrap',
): string | null {
  const why = busy(w);
  if (why) return why;
  const site = siteHere(ctx, w);
  if (!site?.services.trade) return 'there’s no trade post here';
  const goods = pack(w);
  const m = goods.magic.find((x) => x.uid === uid);
  const g = goods.grimoires.find((x) => x.uid === uid);
  if (!m && !g) return 'the crew doesn’t have that';
  if (m?.linked) return 'unlink it first';
  const got = Math.floor(
    magicWorth(ctx, uid, w) / ctx.content.currency[take === 'bullets' ? 'bullet' : 'scrap'],
  );
  goods.magic = goods.magic.filter((x) => x !== m);
  goods.grimoires = goods.grimoires.filter((x) => x !== g);
  gain(w, take, got);
  const name = m ? itemLabel(ctx, m) : 'a grimoire';
  addLog(w, `The crew sells ${name} at ${site.name} for ${got} ${take}.`);
  return null;
}
