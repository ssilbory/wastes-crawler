import { describe, expect, it } from 'vitest';
import { leaveRig } from '../../src/game/cwn/wastes/leave.ts';
import { newWastesWorld } from '../../src/game/cwn/wastes/world.ts';
import {
  convoyLine,
  convoyProblem,
  fightFrom,
  fightVehicles,
  fleetRows,
} from '../../src/render/fleet-view.ts';
import { createRng } from '../../src/rules/rng.ts';
import { ctx, kept, operator } from '../game/cwn/wastes/helpers.ts';

const TOWN = { col: 14, row: 12 };
const car = { model: 'car', hp: 9, fuel: 2.36, fault: true };
const bike = { model: 'motorcycle', hp: 10, fuel: 2, fault: false };

const world = (at = TOWN) => {
  const w = newWastesWorld(ctx, [operator('a'), operator('b'), operator('c')], createRng('f'));
  w.position = { ...at };
  w.fleet = [{ ...kept(car), driver: 'b', riders: ['c'] }, kept(bike, 'vehicle-2')];
  return w;
};

describe('the kept vehicles at a garage', () => {
  it('are numbered when two share a model, and an APC keeps its capitals', () => {
    const w = world();
    w.fleet = [kept(car), kept(bike, 'vehicle-2'), kept({ ...car, hp: 0 }, 'vehicle-3')];
    w.fleet.push(kept({ ...car, model: 'apc' }, 'vehicle-4'));
    const rows = fleetRows(ctx, w);
    expect(rows.map((r) => r.name)).toEqual(['Car 1', 'Motorcycle', 'Car 2', 'APC']);
    expect(rows[2]?.seats).toBe('The car is disabled.');
    expect(rows[3]?.ride).toBe('The APC needs a driver first.');
  });

  it('show their state, seats, and the garage’s prices', () => {
    const w = world();
    const [first, second] = fleetRows(ctx, w);
    expect(first).toMatchObject({
      key: 'vehicle-1',
      name: 'Car',
      line: 'Car · 9/30 HP · driven',
      text: [
        '9/30 HP.',
        'Fuel 2.3/5, with a fault that burns double fuel.',
        'With the rig.',
        'b drives, with c aboard.',
      ],
      driver: 'b',
      riders: ['c'],
      picks: [
        { id: 'a', name: 'a' },
        { id: 'b', name: 'b' },
        { id: 'c', name: 'c' },
      ],
      seats: null,
      ride: null,
      repair: { problem: null },
      mend: { problem: null },
      sell: { price: 375, problem: null },
      leave: null,
    });
    expect(first?.repair.price).toBeGreaterThan(0);
    expect(second).toMatchObject({
      line: 'Motorcycle · 10/10 HP · towed',
      ride: 'The motorcycle needs a driver first.',
      repair: { problem: 'The motorcycle has no damage.' },
      mend: { problem: 'The motorcycle has no fault.' },
    });
    expect(second?.text.at(-1)).toBe('No one drives it: it’s towed behind the convoy.');
  });

  it('say why nothing can be done away from a garage, or while busy', () => {
    const w = world({ col: 20, row: 4 });
    w.fleet[1] = { ...kept(bike, 'vehicle-2'), hp: 0 };
    const [, bike2] = fleetRows(ctx, w);
    expect(bike2).toMatchObject({
      line: 'Motorcycle · 0/10 HP · disabled',
      seats: 'The motorcycle is disabled.',
      repair: { problem: 'That takes a garage.' },
    });
    expect(bike2?.text[0]).toBe('0/10 HP: disabled until a garage repairs it.');
    w.fleet[0] = { ...kept(car), driver: 'b' };
    expect(fleetRows(ctx, w)[0]?.text[3]).toBe('b drives.');
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(fleetRows(ctx, w)[0]?.seats).toBe('Deal with the encounter first.');
  });

  it('tell one out with the party from those at the parked rig', () => {
    const w = world({ col: 3, row: 2 });
    expect(leaveRig(ctx, w, { stay: ['a'], vehicle: 'vehicle-1' })).toBeNull();
    const [out, parked] = fleetRows(ctx, w);
    expect([out?.line, out?.text[2], parked?.text[2]]).toEqual([
      'Car · 9/30 HP · with the party',
      'Out with the party.',
      'With the parked rig.',
    ]);
  });
});

describe('the convoy', () => {
  it('is the rig and its kept vehicles, and why it can’t move', () => {
    const w = world();
    expect(convoyLine(w)).toBe('The rig and 2 kept vehicles, 1 towed');
    expect(convoyProblem(ctx, w)).toBeNull();
    w.fleet = [kept(bike)];
    expect(convoyLine(w)).toBe('The rig and 1 kept vehicle, 1 towed');
    w.fleet = [{ ...kept(bike), driver: 'b' }];
    expect(convoyLine(w)).toBe('The rig and 1 kept vehicle');
    w.fleet = [kept(bike), kept(car, 'vehicle-2')];
    expect(convoyProblem(ctx, w)).toBe(
      '2 vehicles have no driver and the convoy can tow 1: give one a driver, leave one behind, or sell one at a garage.',
    );
    w.fleet = [];
    expect(convoyLine(w)).toBeNull();
  });
});

describe('the vehicles in a road fight', () => {
  it('are the rig alone, the convoy, or the party’s car', () => {
    const w = world({ col: 3, row: 2 });
    expect([fightVehicles(ctx, w), fightFrom(ctx, w)]).toEqual([
      'The rig and the car fight side by side.',
      'the vehicles',
    ]);
    w.fleet = [
      { ...kept(car), driver: 'b' },
      { ...kept(bike, 'vehicle-2'), driver: 'c' },
    ];
    expect(fightVehicles(ctx, w)).toBe('The rig, the car, and the motorcycle fight side by side.');
    w.fleet = [];
    expect([fightVehicles(ctx, w), fightFrom(ctx, w)]).toEqual([null, 'the rig']);
    const out = world({ col: 3, row: 2 });
    expect(leaveRig(ctx, out, { stay: ['a'], vehicle: 'vehicle-1' })).toBeNull();
    expect([fightVehicles(ctx, out), fightFrom(ctx, out)]).toEqual([
      'The party fights from the car.',
      'the car',
    ]);
    const home = world({ col: 3, row: 2 });
    home.crew.push(operator('d'));
    home.fleet.push({ ...kept(bike, 'vehicle-3'), driver: 'd' });
    expect(leaveRig(ctx, home, { stay: ['a', 'b', 'c'], vehicle: 'vehicle-3' })).toBeNull();
    home.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    home.encounter.group = 'rig';
    expect([fightVehicles(ctx, home), fightFrom(ctx, home)]).toEqual([
      'The rig and the car fight side by side.',
      'the vehicles',
    ]);
  });
});
