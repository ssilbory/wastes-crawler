import { describe, expect, it } from 'vitest';
import type { FleetVehicle, WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { aceOffers, buildAceMod } from '../../../../src/game/cwn/wastes/ace-mod.ts';
import { modelOf } from '../../../../src/game/cwn/wastes/chassis.ts';
import {
  mendVehicle,
  repairVehicle,
  sellVehicle,
} from '../../../../src/game/cwn/wastes/fleet-garage.ts';
import { buildMod, modOffers } from '../../../../src/game/cwn/wastes/garage.ts';
import type { Payment } from '../../../../src/game/cwn/wastes/money.ts';
import { partPrice, partsOn, sellPart } from '../../../../src/game/cwn/wastes/parts.ts';
import { fitPart, refitOffers, takeOffPart } from '../../../../src/game/cwn/wastes/refit.ts';
import { removeMod, stripAceMod } from '../../../../src/game/cwn/wastes/strip.ts';
import { buyVehicle } from '../../../../src/game/cwn/wastes/vehicle-sale.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { salePrice } from '../../../../src/rules/cwn/raids.ts';
import { createRng, type Rng } from '../../../../src/rules/rng.ts';
import { ctx as shipped, operator } from './helpers.ts';

/** The game's own maps with no foes about, so only the garage changes what the crew has. */
const ctx: WastesContext = {
  ...shipped,
  content: {
    ...shipped.content,
    maps: shipped.content.maps.map((m) => ({
      ...m,
      encounterOdds: { road: 1e9, ordinary: 1e9, dangerous: 1e9 },
    })),
  },
};
const { scrap, bullet } = ctx.content.currency;
const GARAGES = ctx.content.maps.flatMap((m) =>
  m.sites.filter((s) => s.services.workshop).map((s) => ({ map: m.id, id: s.id, at: s })),
);

const cash = (w: WastesWorld): number =>
  w.stash.scrap * scrap + w.stash.bullets * bullet + w.crew.reduce((s, o) => s + o.cash, 0);

/** Its money and the most a garage would ever pay for its kept vehicles and every part. */
const worth = (w: WastesWorld): number =>
  cash(w) +
  [...w.stash.parts, ...w.fleet.flatMap(partsOn)].reduce((s, p) => s + partPrice(ctx, p), 0) +
  w.fleet.reduce(
    (s, v) => s + salePrice(modelOf(ctx, v).cost, ctx.content.raids.salePercent, 1, 1),
    0,
  );

/** A crew with components to build with; a scrounger gets its repairs and one mod a vehicle free. */
function crewAt(map: string, at: { col: number; row: number }, scrounger = true): WastesWorld {
  const skills = { fix: 3, drive: 3 };
  const ace = [
    { id: 'ace-driver', level: 2 },
    { id: 'tinker', level: 2 },
  ];
  const w = newWastesWorld(
    ctx,
    [
      operator('a', { inventory: [], skills, foci: scrounger ? ace : [], cash: 40_000 }),
      operator('b', { inventory: [], skills, foci: [], cash: 40_000 }),
    ],
    createRng('profit'),
  );
  w.map = map;
  w.position = { col: at.col, row: at.row };
  Object.assign(w.stash, { scrap: 4000, bullets: 40_000, components: 40 });
  return w;
}

const pick = <T>(rng: Rng, xs: readonly T[]): T | undefined =>
  xs[rng.int(0, Math.max(0, xs.length - 1))];
const open = <T extends { problem: string | null }>(offers: readonly T[]): T[] =>
  offers.filter((o) => !o.problem);

type Deal = (w: WastesWorld, v: FleetVehicle, pay: Payment, rng: Rng) => string | null;
/** What a crew can do at a garage with a kept vehicle, each with something picked at random. */
const DEALS: Record<string, Deal> = {
  buy: (w, _, pay, rng) => buyVehicle(ctx, w, pick(rng, ctx.content.fleet.models) as string, pay),
  fit: (w, { uid }, pay, rng) => {
    const offer = pick(rng, open(refitOffers(ctx, w, uid)));
    return offer ? fitPart(ctx, w, offer.part, offer.from, pay, rng, uid) : 'nothing fits';
  },
  takeOff: (w, v, _, rng) => {
    const part = pick(rng, partsOn(v));
    return part ? takeOffPart(ctx, w, part, rng, v.uid) : 'nothing on it';
  },
  sellPart: (w, _v, _pay, rng) => {
    const part = pick(rng, w.stash.parts);
    return part ? sellPart(ctx, w, part) : 'no parts';
  },
  build: (w, { uid }, pay, rng) => {
    const offer = pick(rng, open(modOffers(ctx, w, uid)));
    return offer ? buildMod(ctx, w, offer.mod.id, pay, rng, uid) : 'no mod fits';
  },
  strip: (w, { uid, mods }, _, rng) => removeMod(ctx, w, `${mods.at(-1)}`, rng, uid),
  buildFree: (w, { uid }, pay, rng) => {
    const offer = pick(rng, open(aceOffers(ctx, w, uid)));
    return offer ? buildAceMod(ctx, w, offer.mod.id, pay, rng, uid) : 'no free mod fits';
  },
  stripFree: (w, { uid }, _, rng) => stripAceMod(ctx, w, rng, uid),
  // Worn down on the road, then brought back.
  repair: (w, v, pay) => {
    Object.assign(v, { hp: 1, fault: true });
    return repairVehicle(ctx, w, v.uid, pay) ?? mendVehicle(ctx, w, v.uid, pay);
  },
  sell: (w, { uid }) => sellVehicle(ctx, w, uid),
};
const KINDS = Object.keys(DEALS);

/** Sells everything the crew bought. */
function sellUp(w: WastesWorld): void {
  const rng = createRng('sell up');
  for (const { uid } of [...w.fleet]) {
    const now = () => w.fleet.find((v) => v.uid === uid) as FleetVehicle;
    for (const part of partsOn(now())) takeOffPart(ctx, w, part, rng, uid);
    expect(sellVehicle(ctx, w, uid)).toBeNull();
  }
  for (const part of [...w.stash.parts]) sellPart(ctx, w, part);
}

describe('no money in a garage’s vehicles', () => {
  it.each(GARAGES)('buying one to sell again loses money at $id', ({ map, at }) => {
    for (const model of ctx.content.fleet.models) {
      const w = crewAt(map, at);
      const before = cash(w);
      expect(buyVehicle(ctx, w, model, 'scrap')).toBeNull();
      expect(sellVehicle(ctx, w, 'vehicle-1')).toBeNull();
      expect(cash(w)).toBeLessThan(before);
      expect(w.fleet).toEqual([]);
    }
  });

  it.each(GARAGES)('no step of any deal there adds to what the crew could sell: $id', (g) => {
    const done = new Set<string>();
    // With an Ace Driver to scrounge the repairs, and with the garage's bill for them.
    for (const [seed, scrounger] of [true, false, true, false, true, false].entries()) {
      const w = crewAt(g.map, g.at, scrounger);
      const rng = createRng(`${g.id} ${seed}`);
      const start = { cash: cash(w), components: w.stash.components };
      for (let step = 0; step < 150; step++) {
        const before = worth(w);
        const v = pick(rng, w.fleet);
        const kind = v ? (pick(rng, KINDS) as string) : 'buy';
        const pay = pick(rng, ['scrap', 'bullets', 'credits']) as Payment;
        if (DEALS[kind]?.(w, v as FleetVehicle, pay, rng) === null) done.add(kind);
        expect(worth(w)).toBeLessThanOrEqual(before);
        expect(w.stash.components).toBeLessThanOrEqual(start.components);
      }
      sellUp(w);
      expect(w.over).toBe(false);
      expect(cash(w)).toBeLessThan(start.cash);
    }
    expect([...done].sort()).toEqual([...KINDS].sort());
  });
});
