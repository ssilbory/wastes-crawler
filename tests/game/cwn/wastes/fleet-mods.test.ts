import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { hostStats } from '../../../../src/game/cwn/wastes/chassis.ts';
import {
  buildMod,
  hostProblem,
  modOffers,
  paidAt,
  rigStripProblem,
  takeOff,
  toolsReach,
} from '../../../../src/game/cwn/wastes/garage.ts';
import { leaveRig } from '../../../../src/game/cwn/wastes/leave.ts';
import { fitProblem } from '../../../../src/game/cwn/wastes/fit.ts';
import { seatsProblem } from '../../../../src/game/cwn/wastes/passengers.ts';
import { newWastesWorld, rigTank } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { kept, operator, tinyCtx } from './helpers.ts';

const car = { model: 'car', hp: 30, fuel: 5, fault: false };
const tech = (id: string) => operator(id, { foci: [], skills: { fix: 1, drive: 1 } });

/** Two techs at the tiny map's garage, a rig with no mods, and a car in the fleet. */
function garage(): WastesWorld {
  const w = newWastesWorld(tinyCtx, [tech('a'), tech('b')], createRng('g'));
  Object.assign(w.rig, { mods: [], factory: [] });
  w.rig.fuel = rigTank(tinyCtx, w);
  Object.assign(w.stash, { components: 3, scrap: 5000 });
  w.fleet = [kept(car, 'vehicle-1')];
  return w;
}
const offer = (w: WastesWorld, id: string, ref = 'vehicle-1') =>
  modOffers(tinyCtx, w, ref).find((o) => o.mod.id === id);
const carOf = (w: WastesWorld) => w.fleet[0] as WastesWorld['fleet'][number];

describe('a garage’s mods on a kept vehicle (CWN 2.8.2, 3.9.4)', () => {
  it('prices each mod from the vehicle’s own list price', () => {
    const w = garage();
    // Chassis I is a quarter of the list price: $1,250 on a $5,000 car, $1,875 on the truck.
    expect(offer(w, 'chassis-1', 'rig')?.dollars).toBe(1875 + 500 * 4);
    expect(offer(w, 'chassis-1')?.dollars).toBe(1250 + 500 * 4);
    expect(modOffers(tinyCtx, w, 'gone')).toEqual([]);
    expect(fitProblem(tinyCtx, w, { mods: ['chassis-2'] }, 'vehicle-1')).toBe(
      'Chassis II needs Chassis I',
    );
  });

  it('builds onto the vehicle picked, not the rig, and strips it off again', () => {
    const w = garage();
    expect(buildMod(tinyCtx, w, 'chassis-1', 'scrap', createRng('d'), 'gone')).toBe(
      'there’s no such vehicle',
    );
    expect(buildMod(tinyCtx, w, 'chassis-1', 'scrap', createRng('d'), 'vehicle-1')).toBeNull();
    expect(carOf(w)).toMatchObject({ mods: ['chassis-1'], paid: [1], seq: [1] });
    expect(w.rig.mods).toEqual([]);
    expect(w.stash.components).toBe(2);
    expect(w.log).toContain(
      'The crew rents the garage and builds Chassis I onto the car: 4 days, $3250.',
    );
    expect(paidAt(tinyCtx, w, 0, 'vehicle-1')).toBe(1);
    expect(rigStripProblem(tinyCtx, w, 'engine-1', 'vehicle-1')).toBe('the car has no such mod');
    expect(rigStripProblem(tinyCtx, w, 'chassis-1', 'vehicle-1')).toBeNull();
  });

  it('works on a kept vehicle only with the group being played', () => {
    const w = garage();
    expect([hostProblem(w, 'rig'), hostProblem(w, 'vehicle-1')]).toEqual([null, null]);
    expect(hostProblem(w, 'gone')).toBe('there’s no such vehicle');
    w.fleet = [...w.fleet, kept(car, 'vehicle-2')];
    carOf(w).driver = 'a';
    expect(leaveRig(tinyCtx, w, { stay: ['b'], vehicle: 'vehicle-1' })).toBeNull();
    expect(hostProblem(w, 'vehicle-1')).toBeNull();
    expect(seatsProblem(tinyCtx, w, { mods: [] }, 'vehicle-1')).toBeNull();
    expect(hostProblem(w, 'vehicle-2')).toBe('it’s with the rig: go back to it first');
    expect(hostProblem(w, 'rig')).toBe('the rig is parked here: get back in first');
    // The party's own components pay for it, and it took none.
    expect(offer(w, 'chassis-1')?.problem).toBe('needs 1 special components');
  });

  it('reaches a vehicle with a garage, its own Tool Rack, or the rig’s while it’s with the rig', () => {
    const w = garage();
    w.position = { col: 2, row: 1 };
    // The stock rig carries a Tool Rack (3.9.2).
    expect(toolsReach(tinyCtx, w, 'vehicle-1')).toBe(true);
    w.rig.design = { model: 'truck', fittings: [], weapons: [] };
    expect(toolsReach(tinyCtx, w, 'vehicle-1')).toBe(false);
    carOf(w).mods = ['engine-1'];
    expect(rigStripProblem(tinyCtx, w, 'engine-1', 'vehicle-1')).toBe(
      'it takes a garage or a Tool Rack',
    );
    carOf(w).fittings = ['tool-rack'];
    expect(toolsReach(tinyCtx, w, 'vehicle-1')).toBe(true);
  });

  it('loses hit points and fuel past what the vehicle holds once a mod comes off', () => {
    const w = garage();
    w.rig.mods = ['chassis-1', 'supplementary-tanks'];
    w.rig.hp = 40;
    w.rig.fuel = 30;
    takeOff(tinyCtx, w, 0);
    expect(w.rig.hp).toBe(35);
    takeOff(tinyCtx, w, 0);
    expect(w.rig.fuel).toBe(10);
    const v = carOf(w);
    v.mods = ['augmented-armor'];
    v.hp = hostStats(tinyCtx, w, 'vehicle-1').hp;
    takeOff(tinyCtx, w, 0, 'vehicle-1');
    expect(carOf(w).hp).toBe(30);
  });

  it('keeps a seat for everyone in a kept vehicle', () => {
    const w = garage();
    const v = carOf(w);
    v.mods = ['extra-seating'];
    v.factory = ['extra-seating'];
    expect(seatsProblem(tinyCtx, w, { mods: [] }, 'vehicle-1')).toBeNull();
    const many = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => operator(id));
    w.crew = many;
    v.driver = 'a';
    v.riders = ['b', 'c', 'd', 'e', 'f'];
    expect(seatsProblem(tinyCtx, w, { mods: [] }, 'vehicle-1')).toBe(
      '6 have seats in the car, and it would seat 5: take a rider out first',
    );
    expect(rigStripProblem(tinyCtx, w, 'extra-seating', 'vehicle-1')).toBe(
      '6 have seats in the car, and it would seat 5: take a rider out first',
    );
  });
});
