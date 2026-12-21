import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import {
  mendPrice,
  mendProblem,
  mendVehicle,
  repairPrice,
  repairProblem,
  repairVehicle,
  sellVehicle,
} from '../../../../src/game/cwn/wastes/fleet-garage.ts';
import { leaveRig } from '../../../../src/game/cwn/wastes/leave.ts';
import { priceHere } from '../../../../src/game/cwn/wastes/sites.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { ctx, kept, operator } from './helpers.ts';

const TOWN = { col: 14, row: 12 };
const MARKET = { col: 20, row: 4 };
const car = { model: 'car', hp: 9, fuel: 0, fault: true };

const garage = (at = TOWN): WastesWorld => {
  const w = newWastesWorld(ctx, [operator('a'), operator('b')], createRng('garage'));
  w.position = { ...at };
  w.stash.bullets = 0;
  w.stash.scrap = 1000;
  w.fleet = [kept(car)];
  return w;
};
const v = (w: WastesWorld) => w.fleet[0] as WastesWorld['fleet'][number];

describe('a garage’s work on a kept vehicle', () => {
  it('repairs it to full at so much a hit point, at the map’s markup', () => {
    const w = garage();
    const price = priceHere(ctx, w, 21 * ctx.content.fleet.repairPerHp);
    expect(repairPrice(ctx, w, v(w))).toBe(price);
    expect(repairVehicle(ctx, w, 'vehicle-1', 'credits')).toBe('credits are no good out here');
    expect(repairVehicle(ctx, w, 'vehicle-1', 'scrap')).toBeNull();
    expect(v(w).hp).toBe(30);
    expect(w.stash.scrap).toBe(1000 - Math.ceil(price / ctx.content.currency.scrap));
    expect(w.log.at(-1)).toBe(`The garage repairs the car for $${price} in scrap.`);
    expect(repairVehicle(ctx, w, 'vehicle-1', 'scrap')).toBe('the car has no damage');
  });

  it('repairs it for free with an Ace Driver or Roamer in the group (3.9.1)', () => {
    const w = garage();
    w.crew.push(operator('r', { name: 'Rook', foci: [{ id: 'roamer', level: 1 }] }));
    expect(repairPrice(ctx, w, v(w))).toBe(0);
    expect(repairVehicle(ctx, w, 'vehicle-1', 'credits')).toBeNull();
    expect([v(w).hp, w.stash.scrap]).toEqual([30, 1000]);
    expect(w.log.at(-1)).toBe('The garage repairs the car with parts Rook scrounges.');
  });

  it('repairs a disabled one too, and mends its fault for a share of list', () => {
    const w = garage();
    v(w).hp = 0;
    expect(repairVehicle(ctx, w, 'vehicle-1', 'scrap')).toBeNull();
    expect(v(w).hp).toBe(30);
    const price = priceHere(ctx, w, Math.ceil((5000 * ctx.content.fleet.mendPercent) / 100));
    expect(mendPrice(ctx, w, v(w))).toBe(price);
    expect(mendVehicle(ctx, w, 'vehicle-1', 'bullets')).toMatch(/^that's \d+ bullets/);
    expect(mendVehicle(ctx, w, 'vehicle-1', 'scrap')).toBeNull();
    expect(v(w).fault).toBe(false);
    expect(w.log.at(-1)).toBe(`The garage mends the fault in the car for $${price} in scrap.`);
    expect(mendProblem(ctx, w, 'vehicle-1')).toBe('the car has no fault');
  });

  it('only works where there’s a garage, on a vehicle that is here', () => {
    const far = garage(MARKET);
    expect(repairProblem(ctx, far, 'vehicle-1')).toBe('that takes a garage');
    expect(mendVehicle(ctx, far, 'vehicle-1', 'scrap')).toBe('that takes a garage');
    expect(sellVehicle(ctx, far, 'vehicle-9')).toBe('there’s no such vehicle');
    far.over = true;
    expect(repairProblem(ctx, far, 'vehicle-1')).toBe('the game is over');
    const parked = garage();
    expect(leaveRig(ctx, parked, { stay: ['a'] })).toBeNull();
    expect(repairProblem(ctx, parked, 'vehicle-1')).toBe('it’s with the rig: go back to it first');
  });
});

describe('selling a party’s own vehicle', () => {
  it('pays the party, which goes on on foot', () => {
    const w = garage();
    w.position = { col: TOWN.col, row: TOWN.row - 1 };
    v(w).driver = 'b';
    expect(leaveRig(ctx, w, { stay: ['a'], vehicle: 'vehicle-1' })).toBeNull();
    w.position = { ...TOWN };
    expect(sellVehicle(ctx, w, 'vehicle-1')).toBeNull();
    const price = Math.floor((5000 * ctx.content.raids.salePercent * 9) / 100 / 30);
    const scrap = Math.floor(price / ctx.content.currency.scrap);
    expect([w.away?.vehicle, w.fleet, w.away?.finds.scrap]).toEqual([null, [], scrap]);
    const home = garage();
    expect(sellVehicle(ctx, home, 'vehicle-1')).toBeNull();
    expect([home.fleet, home.stash.scrap]).toEqual([[], 1000 + scrap]);
    const wreck = garage();
    v(wreck).hp = 0;
    expect(sellVehicle(ctx, wreck, 'vehicle-1')).toBe(
      'the car is disabled: repair it first, or leave it behind',
    );
    expect(wreck.fleet).toHaveLength(1);
  });
});
