// A settlement's trade post (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Trade): a
// seeded stock that changes each week, SRD prices with the map's markup, and selling at a share of
// list. Bought goods go to an operator's pack; cyber supplies go in the rig.
import { takeOne } from './inventory.ts';
import { memoryStick } from '../../../data/memory-stick.ts';
import { stickInUse } from './storage.ts';
import type {
  CwnArmor,
  CwnGear,
  CwnWeapon,
  Cyberdeck,
  Operator,
  OperatorItem,
  WastesSite,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import { sellPrice } from '../../../rules/cwn/settlements.ts';
import { createRng, type Rng } from '../../../rules/rng.ts';
import { BULLETS } from '../combat/setup.ts';
import { payFor, type Payment } from './money.ts';
import { busy, paymentProblem, priceHere, siteHere } from './sites.ts';
import { gain, elsewhere, pack } from './party.ts';
import { addLog, replaceOperator, type WastesContext } from './world.ts';

export type Goods = { kind: OperatorItem['kind']; id: string; name: string; price: number };

/** A seeded, fair pick of n from a pool. */
function pick<T>(rng: Rng, pool: readonly T[], n: number): T[] {
  const left = [...pool];
  const out: T[] = [];
  while (out.length < n && left.length > 0)
    out.push(left.splice(rng.int(0, left.length - 1), 1)[0] as T);
  return out;
}

/** The dice for a site's stock this week: the same all week, new the next. */
export function stockRng(ctx: WastesContext, w: WastesWorld, site: WastesSite, what: string): Rng {
  const week = Math.floor((w.day - 1) / ctx.content.market.restockDays);
  return createRng(`${w.stockSeed}:${site.id}:${what}:${week}`);
}

type Priced = { id: string; name: string; cost: number | null; restricted?: boolean };

/** Unrestricted goods, plus each restricted one on a 1 in N chance; then the week's pick. */
function shelf<T extends Priced>(
  rng: Rng,
  pool: readonly T[],
  n: number,
  restrictedOdds: number,
): T[] {
  const open = pool.filter((x) => x.cost !== null && x.restricted !== true);
  const rare = pool.filter(
    (x) =>
      x.cost !== null && x.restricted && restrictedOdds > 0 && rng.int(1, restrictedOdds) === 1,
  );
  return pick(rng, [...open, ...rare], n);
}

/** What the trade post here has this week, at today's prices. */
export function stockHere(ctx: WastesContext, w: WastesWorld): Goods[] {
  const site = siteHere(ctx, w);
  const trade = site?.services.trade;
  if (!site || !trade) return [];
  const rng = stockRng(ctx, w, site, 'trade');
  const goods = (kind: Goods['kind'], xs: readonly Priced[]): Goods[] =>
    xs.map((x) => ({ kind, id: x.id, name: x.name, price: priceHere(ctx, w, x.cost as number) }));
  return [
    // Vehicle-only guns are mounts, sold with vehicles; bullets are money.
    ...goods(
      'weapon',
      shelf<CwnWeapon>(
        rng,
        ctx.data.weapons.filter((x) => x.category !== 'vehicle'),
        trade.weapons,
        trade.restrictedOdds,
      ),
    ),
    ...goods('armor', shelf<CwnArmor>(rng, ctx.data.armor, trade.armor, trade.restrictedOdds)),
    ...goods(
      'gear',
      shelf<CwnGear>(
        rng,
        ctx.data.gear.filter((x) => x.id !== BULLETS),
        trade.gear,
        trade.restrictedOdds,
      ),
    ),
    ...goods(
      'deck',
      shelf<Cyberdeck>(
        rng,
        ctx.data.cyberdecks.filter((d) => d.cost <= trade.deckMaxCost),
        trade.decks,
        0,
      ),
    ),
    ...goods('gear', [memoryStick]),
  ];
}

const opIn = (w: WastesWorld, id: string) => w.crew.find((o) => o.id === id);

/** Buys something off the shelf into an operator's pack. */
export function buy(
  ctx: WastesContext,
  w: WastesWorld,
  kind: Goods['kind'],
  id: string,
  operatorId: string,
  pay: Payment,
): string | null {
  const why = busy(w) ?? elsewhere(w, operatorId);
  if (why) return why;
  const site = siteHere(ctx, w) as WastesSite;
  const goods = stockHere(ctx, w).find((g) => g.kind === kind && g.id === id);
  if (!goods) return 'that isn’t on the shelf';
  if (!opIn(w, operatorId)) return 'no such operator';
  const unpaid = paymentProblem(site, pay) ?? payFor(ctx, w, goods.price, pay);
  if (unpaid) return unpaid;
  const buyer = opIn(w, operatorId) as Operator;
  const has = buyer.inventory.find((i) => i.kind === kind && i.id === id && !i.serial);
  const inventory = has
    ? buyer.inventory.map((i) => (i === has ? { ...i, quantity: i.quantity + 1 } : i))
    : [...buyer.inventory, { kind, id, quantity: 1 }];
  replaceOperator(w, operatorId, (o) => ({ ...o, inventory }));
  addLog(w, `${buyer.name} buys ${goods.name} at ${site.name} for $${goods.price} in ${pay}.`);
  return null;
}

/** What an item fetches here: a share of its SRD list price, no markup. */
export function worth(ctx: WastesContext, kind: Goods['kind'], id: string): number {
  const list = {
    weapon: ctx.data.weapons,
    armor: ctx.data.armor,
    gear: [...ctx.data.gear, memoryStick],
    deck: ctx.data.cyberdecks,
  }[kind] as readonly Priced[];
  return sellPrice(list.find((x) => x.id === id)?.cost ?? 0, ctx.content.market.sellPercent);
}

/**
 * Sells one of an operator's things to the trade post, for bullets or scrap at their worth; a
 * modded unit, named by its serial, at its base worth (Sam's call, Gear mods).
 */
export function sell(
  ctx: WastesContext,
  w: WastesWorld,
  operatorId: string,
  kind: Goods['kind'],
  id: string,
  take: 'bullets' | 'scrap',
  serial?: string,
): string | null {
  const why = busy(w) ?? elsewhere(w, operatorId);
  if (why) return why;
  const site = siteHere(ctx, w);
  if (!site?.services.trade) return 'there’s no trade post here';
  const op = opIn(w, operatorId);
  const item = op?.inventory.find((i) => i.kind === kind && i.id === id && i.serial === serial);
  if (!op || !item) return 'they don’t have that';
  if (stickInUse(op, item)) return 'Empty a memory stick before selling it.';
  if (w.modProjects.some((p) => p.serial === serial)) return 'call off the mod work on it first';
  const dollars = worth(ctx, kind, id);
  const got = Math.floor(dollars / ctx.content.currency[take === 'bullets' ? 'bullet' : 'scrap']);
  if (got === 0) return 'that’s worth nothing here';
  replaceOperator(w, operatorId, takeOne(op, item));
  gain(w, take, got);
  addLog(w, `${op.name} sells ${id} at ${site.name} for ${got} ${take}.`);
  return null;
}

/** Buys dollars' worth of cyber maintenance supplies (3.6.1.2), at a trade post or a doc. */
export function buySupplies(
  ctx: WastesContext,
  w: WastesWorld,
  dollars: number,
  pay: Payment,
): string | null {
  const why = busy(w);
  if (why) return why;
  const site = siteHere(ctx, w);
  if (!site?.services.trade && !site?.services.doc)
    return 'supplies are sold at trade posts and docs';
  if (dollars < 1) return 'buy at least a dollar’s worth';
  const price = priceHere(ctx, w, dollars);
  const unpaid = paymentProblem(site, pay) ?? payFor(ctx, w, price, pay);
  if (unpaid) return unpaid;
  pack(w).supplies += dollars;
  addLog(w, `The crew buys $${dollars} of cyber supplies for $${price} in ${pay}.`);
  return null;
}
