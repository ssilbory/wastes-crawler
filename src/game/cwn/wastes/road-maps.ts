import type { WastesSite, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { hexSteps } from '../../../rules/cwn/wastes.ts';
import { hexKey, type Hex } from '../../../rules/hex.ts';
import { route, viewOf } from './map.ts';
import { payFor, type Payment } from './money.ts';
import { busy, paymentProblem, priceHere, siteHere } from './sites.ts';
import { paceOf } from './travel.ts';
import { addLog, type WastesContext } from './world.ts';

interface ChartedRoute {
  map: string;
  path: Hex[];
}

interface RoadMap {
  destination: WastesSite;
  routes: ChartedRoute[];
  steps: number;
}

/** The quickest route to an uncharted settlement or gate, looking locally before across an exit. */
export function roadMapOffer(ctx: WastesContext, w: WastesWorld): RoadMap | null {
  const seller = siteHere(ctx, w);
  if (busy(w) || !seller || seller.kind === 'crawl') return null;
  const travel = paceOf(ctx, w);
  const current = viewOf(ctx.content, w.map);
  const steps = (view: ReturnType<typeof viewOf>, path: Hex[]) =>
    path.reduce((total, h) => total + hexSteps(view.danger(h) === 'road', travel), 0);

  const destinations = (
    view: ReturnType<typeof viewOf>,
    from: Hex,
    approach: ChartedRoute[],
    approachSteps: number,
  ) => {
    const known = new Set(w.explored[view.map.id] ?? []);
    return view.map.sites.flatMap((destination) => {
      if (
        destination.kind === 'crawl' ||
        (destination.hiddenUntil && !w.ladder.beaten.includes(destination.hiddenUntil)) ||
        known.has(hexKey(destination))
      )
        return [];
      const path = route(view, from, destination, travel);
      return path
        ? [
            {
              destination,
              routes: [...approach, { map: view.map.id, path: [from, ...path] }],
              steps: approachSteps + steps(view, path),
            },
          ]
        : [];
    });
  };

  const local = destinations(current, w.position, [], 0);
  const offers =
    local.length > 0
      ? local
      : current.map.exits.flatMap((exit) => {
          const path = route(current, w.position, exit, travel);
          if (!path) return [];
          return destinations(
            viewOf(ctx.content, exit.to.map),
            exit.to,
            [{ map: w.map, path }],
            steps(current, path),
          );
        });
  return offers.sort((a, b) => a.steps - b.steps)[0] ?? null;
}

/** A locally marked-up map price, when maps are sold in this campaign. */
export function roadMapPrice(ctx: WastesContext, w: WastesWorld): number | null {
  const base = ctx.content.roadMapPrice;
  return base === undefined ? null : priceHere(ctx, w, base);
}

/** Road maps use the settlement payment and markup rules in docs/rules-adaptation.md. */
export function buyRoadMap(
  ctx: WastesContext,
  w: WastesWorld,
  destinationId: string,
  pay: Payment,
): string | null {
  const why = busy(w);
  if (why) return why;
  const seller = siteHere(ctx, w);
  const offer = roadMapOffer(ctx, w);
  const price = roadMapPrice(ctx, w);
  if (!seller || !offer || offer.destination.id !== destinationId || price === null)
    return 'that road map is unavailable here';
  const unpaid = paymentProblem(seller, pay) ?? payFor(ctx, w, price, pay);
  if (unpaid) return unpaid;
  for (const { map, path } of offer.routes) {
    const known = new Set(w.explored[map] ?? []);
    for (const h of path) known.add(hexKey(h));
    w.explored[map] = [...known];
  }
  addLog(w, `The crew buys a road map to ${offer.destination.name}.`);
  return null;
}
