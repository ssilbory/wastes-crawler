import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { burnHex, dayShort, hexShort } from '../../../../src/game/cwn/wastes/convoy-fuel.ts';
import { travelTo } from '../../../../src/game/cwn/wastes/journey.ts';
import {
  fuelExit,
  fuelShortfall,
  NO_FUEL,
  scavengeFuel,
  step,
  takeExit,
} from '../../../../src/game/cwn/wastes/travel.ts';
import { paceOf } from '../../../../src/game/cwn/wastes/pace.ts';
import { calm, crewOut, dice, splitCrew } from './split-helpers.ts';
import { kept } from './helpers.ts';

const car = { model: 'car', hp: 30, fuel: 5, fault: false };
const bike = { model: 'motorcycle', hp: 10, fuel: 2, fault: true };
const ROAD = { col: 3, row: 1 };

/** A crew with a car driven by b and a motorcycle towed behind the rig. */
function convoy(): WastesWorld {
  const w = crewOut();
  w.fleet = [{ ...kept(car), driver: 'b' }, kept(bike, 'vehicle-2')];
  return w;
}
const fleetOf = (w: WastesWorld, i = 0) => w.fleet[i] as WastesWorld['fleet'][number];

/** The party out in the car, b at the wheel, with 4 fuel in its cans. */
function inCar(): WastesWorld {
  const w = splitCrew(['a'], { vehicle: 'vehicle-1', fuel: 4 }, convoy());
  return w;
}

describe('a convoy on the road', () => {
  it('burns each driven tank, then the jerrycans; the towed vehicle burns none', () => {
    const w = convoy();
    w.position = { col: 3, row: 2 };
    w.rig.fuel = 1;
    fleetOf(w).fuel = 1;
    expect(step(calm, w, { col: 2, row: 2 }, dice())).toBeNull();
    // An open hex is a quarter day: 2.5 for the rig, 1.25 for the car.
    expect([w.rig.fuel, fleetOf(w).fuel, fleetOf(w, 1).fuel]).toEqual([0, 0, 2]);
    expect(w.rig.spare).toBe(10 - 1.5 - 0.25);
  });

  it('won’t move short of fuel, or with more to tow than it can', () => {
    const w = convoy();
    w.rig.spare = 0;
    w.rig.fuel = 2.5;
    fleetOf(w).fuel = 1;
    expect(hexShort(calm, w, 2)).toBe(0.25);
    expect(step(calm, w, { col: 2, row: 2 }, dice())).toBe(NO_FUEL);
    expect(burnHex(calm, w, 2)).toBe(false);
    expect(fleetOf(w).fuel).toBe(1);
    fleetOf(w).driver = null;
    expect(step(calm, w, { col: 2, row: 2 }, dice())).toMatch(/^2 vehicles have no driver/);
    w.position = { col: 5, row: 1 };
    expect(takeExit(calm, w, dice())).toMatch(/^2 vehicles have no driver/);
  });

  it('warns of fuel for the next hex and the next day, and scavenges into the jerrycans', () => {
    const w = convoy();
    w.rig.spare = 0;
    w.rig.fuel = 2.5;
    fleetOf(w).fuel = 0.625;
    expect(fuelExit(calm, w, { col: 2, row: 2 })).toEqual({ reachable: ROAD, routeBlocked: true });
    expect(fuelShortfall(calm, w)).toBe(0.625);
    expect(dayShort(calm, w)).toBe(true);
    expect(scavengeFuel(calm, w, dice())).toBeNull();
    expect([w.rig.spare, w.rig.fuel]).toEqual([0.625, 2.5]);
    fleetOf(w).driver = null;
    fleetOf(w, 1).driver = 'c';
    expect(fuelShortfall(calm, w)).toBe(0);
    w.rig.hp = 0;
    expect(fuelExit(calm, w)).toBeNull();
  });

  it('stops a journey where the fuel won’t last another day', () => {
    const w = convoy();
    w.rig.fuel = 10;
    w.rig.spare = 2;
    fleetOf(w).fuel = 0;
    w.steps = 7;
    expect(travelTo(calm, w, { col: 2, row: 2 }, dice())).toBe(
      'fuel is running low: refuel before travelling on',
    );
    expect(w.log.at(-1)).toBe('The rig stops: the fuel won’t last another day’s driving.');
  });
});

describe('a party out in a kept vehicle', () => {
  it('drives at the rig’s pace on its own tank, then its cans', () => {
    const w = inCar();
    expect(paceOf(calm, w)).toEqual(calm.content.travel);
    fleetOf(w).fuel = 1;
    expect(step(calm, w, { col: 2, row: 2 }, dice())).toBeNull();
    expect([fleetOf(w).fuel, w.away?.fuel, w.rig.fuel]).toEqual([0, 3.75, 30]);
    expect(fuelExit(calm, w)).not.toBeNull();
    expect(fuelShortfall(calm, w)).toBe(0);
    expect(hexShort(calm, splitCrew(['a']), 2)).toBe(0);
    expect(burnHex(calm, splitCrew(['a']), 2)).toBe(true);
  });

  it('can’t move with its vehicle disabled or no one at the wheel', () => {
    const w = inCar();
    fleetOf(w).driver = null;
    expect(step(calm, w, { col: 2, row: 2 }, dice())).toBe(
      'the party needs someone at the wheel of the car',
    );
    fleetOf(w).hp = 0;
    expect(step(calm, w, { col: 2, row: 2 }, dice())).toBe(
      'the car is disabled: leave it behind to go on on foot',
    );
  });

  it('scavenges for its own tank when it and its cans run dry', () => {
    const w = inCar();
    expect(scavengeFuel(calm, w, dice())).toBe('the car is not stranded for fuel');
    fleetOf(w).fuel = 0;
    (w.away as NonNullable<WastesWorld['away']>).fuel = 0;
    expect(fuelShortfall(calm, w)).toBe(0.625);
    expect(scavengeFuel(calm, w, dice())).toBeNull();
    expect([fleetOf(w).fuel, w.log.at(-1)]).toEqual([
      0.625,
      'The party spends the day scavenging and finds 0.625 fuel.',
    ]);
  });

  it('stops its journey short of a day’s fuel', () => {
    const w = inCar();
    fleetOf(w).fuel = 4;
    (w.away as NonNullable<WastesWorld['away']>).fuel = 0;
    w.steps = 7;
    expect(travelTo(calm, w, { col: 2, row: 2 }, dice())).toBe(
      'fuel is running low: refuel before travelling on',
    );
    expect(w.log.at(-1)).toBe('The party stops: the fuel won’t last another day’s driving.');
  });
});
