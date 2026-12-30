import { describe, expect, it } from 'vitest';
import type { FleetVehicle, WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { numberedName } from '../../../../src/game/cwn/wastes/chassis.ts';
import {
  assignDriver,
  fleetStats,
  fleetTank,
  setRiders,
  towProblem,
} from '../../../../src/game/cwn/wastes/fleet.ts';
import { leaveRig } from '../../../../src/game/cwn/wastes/leave.ts';
import type { Payment } from '../../../../src/game/cwn/wastes/money.ts';
import { fitPart } from '../../../../src/game/cwn/wastes/refit.ts';
import { readWastesSlot } from '../../../../src/game/cwn/wastes/save.ts';
import { priceHere } from '../../../../src/game/cwn/wastes/sites.ts';
import { takeExit } from '../../../../src/game/cwn/wastes/travel.ts';
import { buyVehicle, vehicleOffers } from '../../../../src/game/cwn/wastes/vehicle-sale.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { withGuard } from './guard-helpers.ts';
import { ctx as shipped, kept, operator } from './helpers.ts';
import { atGarage, car, fitting } from './refit-helpers.ts';
import { calm as ctx, thugs } from './split-helpers.ts';
import { townCtx } from './town.ts';

const rng = () => createRng('sale');
/** So many operators at the garage with these vehicles, and scrap for more. */
const crewOf = (n: number, fleet: FleetVehicle[] = []): WastesWorld => {
  const ids = ['a', 'b', 'c', 'd'].slice(0, n);
  const w = atGarage(ids.map((id) => operator(id, { inventory: [], foci: [], cash: 0 })));
  w.fleet = fleet;
  return w;
};
const driven = (uid: string, driver: string, riders: string[] = []): FleetVehicle => ({
  ...kept(car, uid),
  driver,
  riders,
});
const strands = (w: WastesWorld, model = 'car') =>
  vehicleOffers(ctx, w, 'scrap').find((o) => o.model === model)?.strands;
const problems = (w: WastesWorld, pay: Payment = 'scrap', c = ctx) =>
  vehicleOffers(c, w, pay).map((o) => o.problem);

describe('buying a new vehicle (Buying vehicles)', () => {
  it('sells every model new and bare, with full hit points and tank, and no driver', () => {
    for (const { model, stats, fuel, dollars } of vehicleOffers(ctx, crewOf(2), 'scrap')) {
      const w = crewOf(2);
      expect(buyVehicle(ctx, w, model, 'scrap')).toBeNull();
      const v = nth(w.fleet, 0);
      expect(v).toEqual(kept({ model, hp: stats.hp, fuel, fault: false }));
      expect([v.hp, v.fuel]).toEqual([fleetStats(ctx, w, v).hp, fleetTank(ctx, w, v)]);
      expect(dollars).toBe(ctx.data.vehicles.find((x) => x.id === model)?.cost);
      // At once: no day and no time of day passes.
      expect([w.day, w.steps, w.log.at(-1)]).toEqual([
        1,
        0,
        `The crew buys a new ${model} for $${dollars} in scrap. It has no driver yet.`,
      ]);
    }
    expect(vehicleOffers(ctx, crewOf(2), 'scrap').map((o) => [o.model, o.dollars])).toEqual([
      ['motorcycle', 1000],
      ['car', 5000],
      ['truck', 7500],
    ]);
  });

  it('is offered at every garage, at the map’s markup', () => {
    let garages = 0;
    for (const map of shipped.content.maps)
      for (const site of map.sites.filter((s) => s.services.workshop)) {
        garages++;
        const w = newWastesWorld(shipped, [operator('a')], rng());
        w.map = map.id;
        w.position = { col: site.col, row: site.row };
        expect(vehicleOffers(shipped, w, 'scrap').map((o) => o.dollars)).toEqual(
          [1000, 5000, 7500].map((list) => Math.ceil((list * (100 + map.markup)) / 100)),
        );
      }
    expect(garages).toBe(7);
  });

  it('takes bullets, scrap, or credits, and credits only where they’re good', () => {
    const w = crewOf(2);
    const price = priceHere(ctx, w, 1000);
    w.stash.bullets = price;
    w.stash.scrap = price / ctx.content.currency.scrap;
    nth(w.crew, 0).cash = price - 100;
    nth(w.crew, 1).cash = 100;
    for (const pay of ['bullets', 'scrap', 'credits'] as const)
      expect(buyVehicle(ctx, w, 'motorcycle', pay)).toBeNull();
    expect([w.stash.bullets, w.stash.scrap, ...w.crew.map((o) => o.cash)]).toEqual([0, 0, 0, 0]);
    expect(w.fleet).toHaveLength(3);
    const town = crewOf(1);
    town.position = { col: 3, row: 1 };
    nth(town.crew, 0).cash = 1e6;
    expect(problems(town, 'credits', townCtx)).toEqual(
      Array.from({ length: 3 }, () => 'credits are no good out here'),
    );
    expect(buyVehicle(townCtx, town, 'car', 'credits')).toBe('credits are no good out here');
    expect(town.fleet).toEqual([]);
  });

  it('says what it costs when the crew can’t pay, and takes nothing', () => {
    const w = crewOf(2);
    Object.assign(w.stash, { scrap: 499, bullets: 4999 });
    nth(w.crew, 0).cash = 10;
    const before = structuredClone(w);
    const short = {
      scrap: "that's 500 scrap, and the rig holds 499",
      bullets: "that's 5000 bullets, and the rig holds 4999",
      credits: "that's $5000, and the crew has $10",
    };
    for (const pay of ['scrap', 'bullets', 'credits'] as const) {
      expect(buyVehicle(ctx, w, 'car', pay)).toBe(short[pay]);
      expect(problems(w, pay)[1]).toBe(short[pay]);
    }
    expect(problems(w)[0]).toBeNull();
    expect(w).toEqual(before);
  });

  it('has no limit, and numbers those of one model', () => {
    const w = crewOf(2);
    for (let i = 0; i < 12; i++) expect(buyVehicle(ctx, w, 'car', 'scrap')).toBeNull();
    expect(buyVehicle(ctx, w, 'truck', 'scrap')).toBeNull();
    expect(new Set(w.fleet.map((v) => v.uid)).size).toBe(13);
    const names = w.fleet.map((v) => numberedName(ctx, w, v));
    expect([names[0], names[1], names[11], names[12]]).toEqual([
      'Car 1',
      'Car 2',
      'Car 12',
      'Truck',
    ]);
  });

  it('refuses a model it doesn’t sell, a pending fight, and a game that’s over', () => {
    const w = crewOf(2);
    expect(buyVehicle(ctx, w, 'apc', 'scrap')).toBe('the garage doesn’t sell that');
    w.encounter = thugs();
    const fight = 'deal with the encounter first';
    expect(problems(w)).toEqual([fight, fight, fight]);
    expect(buyVehicle(ctx, w, 'car', 'scrap')).toBe(fight);
    w.over = true;
    expect(buyVehicle(ctx, w, 'car', 'scrap')).toBe('the game is over');
    expect(w.fleet).toEqual([]);
  });

  it('takes a garage', () => {
    const w = crewOf(2);
    w.position = { col: 2, row: 1 };
    expect(vehicleOffers(ctx, w, 'scrap')).toEqual([]);
    expect(buyVehicle(ctx, w, 'car', 'scrap')).toBe('that takes a garage');
  });

  it('needs the rig: a party away is told why', () => {
    const here = 'the rig is parked here: get back in first';
    const w = crewOf(3, [driven('vehicle-1', 'a')]);
    expect(leaveRig(ctx, w, { stay: ['b', 'c'], vehicle: 'vehicle-1' })).toBeNull();
    expect(problems(w)).toEqual([here, here, here]);
    expect(buyVehicle(ctx, w, 'car', 'scrap')).toBe(here);
    const far = crewOf(2);
    far.position = { col: 2, row: 1 };
    expect(leaveRig(ctx, far, { stay: ['b'] })).toBeNull();
    far.position = { col: 1, row: 1 };
    expect(buyVehicle(ctx, far, 'car', 'scrap')).toBe(
      'the rig is parked at 2,1: go back to it first',
    );
    expect(far.fleet).toEqual([]);
  });
});

describe('a vehicle no one can drive or tow', () => {
  it('warns only with no driver free and no tow free', () => {
    // A driver and a tow free; only a driver; only a tow; neither.
    expect(strands(crewOf(2))).toBe(false);
    expect(strands(crewOf(2, [kept(car)]))).toBe(false);
    expect(strands(crewOf(1))).toBe(false);
    expect(strands(crewOf(1, [kept(car)]))).toBe(true);
  });

  it('is what stops the rig once bought, until one is driven, sold, or left', () => {
    const w = crewOf(1, [kept(car)]);
    expect(towProblem(ctx, w)).toBeNull();
    expect(buyVehicle(ctx, w, 'car', 'scrap')).toBeNull();
    expect(towProblem(ctx, w)).toMatch(/^2 vehicles have no driver and the convoy can tow 1:/);
    w.fleet = w.fleet.slice(1);
    expect(towProblem(ctx, w)).toBeNull();
  });

  it('counts a driven vehicle’s tow, but not its driver, who’d leave that one', () => {
    // One at the rig’s wheel and one driving: the rig and the car tow one each.
    const w = crewOf(2, [driven('vehicle-1', 'b')]);
    for (const expected of [false, false, true]) {
      expect(strands(w)).toBe(expected);
      expect(buyVehicle(ctx, w, 'motorcycle', 'scrap')).toBeNull();
    }
  });

  it('counts a rider, and the driver of one that has broken down', () => {
    const towed = [kept(car, 'vehicle-8'), kept(car, 'vehicle-9')];
    const rider = crewOf(3, [driven('vehicle-1', 'b', ['c']), ...towed]);
    expect(strands(rider)).toBe(false);
    expect(buyVehicle(ctx, rider, 'car', 'scrap')).toBeNull();
    expect(assignDriver(ctx, rider, nth(rider.fleet, 3).uid, 'c')).toBeNull();
    expect(towProblem(ctx, rider)).toBeNull();
    const broken = { ...driven('vehicle-1', 'b'), mods: ['engine-1'], backlog: { 'engine-1': 7 } };
    expect(strands(crewOf(2, [broken]))).toBe(false);
  });

  it('doesn’t count hired guards, who never take the wheel', () => {
    const w = crewOf(1, [kept(car)]);
    expect(strands(withGuard(w, 'Bo'))).toBe(true);
  });
});

describe('a bought vehicle afterward', () => {
  it('takes a driver, riders, and parts, and comes back from a save', () => {
    const w = crewOf(3);
    expect(buyVehicle(ctx, w, 'truck', 'scrap')).toBeNull();
    const { uid } = nth(w.fleet, 0);
    expect(assignDriver(ctx, w, uid, 'b')).toBeNull();
    expect(setRiders(ctx, w, uid, ['c'])).toBeNull();
    expect(fitPart(ctx, w, fitting('ram-plate'), 'shelf', 'scrap', rng(), uid)).toBeNull();
    expect(nth(w.fleet, 0)).toMatchObject({ driver: 'b', riders: ['c'], fittings: ['ram-plate'] });
    expect(readWastesSlot(JSON.stringify(w))).toEqual({ kind: 'world', world: w });
  });

  it('leaves the map with the rig, towed or driven, but not one too many', () => {
    const exit = { col: 5, row: 1 };
    for (const driver of [null, 'b']) {
      const w = crewOf(2);
      expect(buyVehicle(ctx, w, 'car', 'scrap')).toBeNull();
      if (driver) expect(assignDriver(ctx, w, 'vehicle-1', driver)).toBeNull();
      w.position = { ...exit };
      const bought = structuredClone(w.fleet);
      expect(takeExit(ctx, w, rng())).toBeNull();
      expect([w.map, w.fleet]).toEqual(['other', bought]);
    }
    const w = crewOf(1);
    for (const model of ['motorcycle', 'motorcycle'])
      expect(buyVehicle(ctx, w, model, 'scrap')).toBeNull();
    w.position = { ...exit };
    expect(takeExit(ctx, w, rng())).toMatch(/^2 vehicles have no driver/);
    expect(w.map).toBe('tiny');
  });
});
