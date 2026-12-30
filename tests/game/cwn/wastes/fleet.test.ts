import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import {
  abandonProblem,
  abandonVehicle,
  addRide,
  assignDriver,
  disable,
  driven,
  driverProblem,
  fleetDaily,
  fleetHere,
  fleetId,
  fleetName,
  fleetStats,
  fleetTank,
  nextUid,
  rigFleet,
  ridersProblem,
  setRiders,
  theVehicle,
  towProblem,
  unseat,
} from '../../../../src/game/cwn/wastes/fleet.ts';
import { calm, crewOut, splitCrew, thugs } from './split-helpers.ts';
import { kept } from './helpers.ts';

const car = { model: 'car', hp: 30, fuel: 5, fault: false };
const bike = { model: 'motorcycle', hp: 10, fuel: 2, fault: true };

/** Three operators on open ground with a car and a motorcycle in the fleet. */
function convoy(): WastesWorld {
  const w = crewOut();
  w.fleet = [kept(car, 'vehicle-1'), kept(bike, 'vehicle-2')];
  return w;
}

const fleetOf = (w: WastesWorld, uid: string) =>
  w.fleet.find((v) => v.uid === uid) as WastesWorld['fleet'][number];

describe('a kept vehicle', () => {
  it('has its model’s name, numbers, and a tank of its size', () => {
    const v = kept(car);
    expect([fleetName(calm, v), theVehicle(calm, v), fleetId(v)]).toEqual([
      'Car',
      'the car',
      'fleet-vehicle-1',
    ]);
    const w = convoy();
    expect(fleetStats(calm, w, v)).toMatchObject({ hp: 30, crew: 5, size: 'medium' });
    expect(fleetDaily(calm, v)).toBe(calm.content.fuel.tankUnits.medium);
    expect(fleetTank(calm, w, v)).toBe(calm.content.fuel.tankUnits.medium);
    expect([driven(v), driven({ ...v, driver: 'a' })]).toEqual([false, true]);
  });

  it('joins the fleet with a uid of its own and no one aboard', () => {
    const w = crewOut();
    expect(nextUid(w)).toBe('vehicle-1');
    expect(addRide(w, car)).toEqual(kept(car, 'vehicle-1'));
    w.fleet = [...w.fleet, kept(bike, 'vehicle-7'), kept(bike, 'spare')];
    expect(addRide(w, bike).uid).toBe('vehicle-8');
  });
});

describe('where the fleet is', () => {
  it('is with the rig, but for the one a party is out in', () => {
    const w = convoy();
    expect(rigFleet(w).map((v) => v.uid)).toEqual(['vehicle-1', 'vehicle-2']);
    expect(fleetHere(w)).toEqual(w.fleet);
    const walking = splitCrew(['a'], {}, convoy());
    expect(fleetHere(walking)).toEqual([]);
    const riding = convoy();
    fleetOf(riding, 'vehicle-1').driver = 'b';
    splitCrew(['a'], { vehicle: 'vehicle-1' }, riding);
    expect(rigFleet(riding).map((v) => v.uid)).toEqual(['vehicle-2']);
    expect(fleetHere(riding).map((v) => v.uid)).toEqual(['vehicle-1']);
  });
});

describe('towing', () => {
  it('tows one behind the rig and one behind each driven vehicle', () => {
    const w = convoy();
    expect(towProblem(calm, w)).toBe(
      '2 vehicles have no driver and the convoy can tow 1: give one a driver, leave one behind, or sell one at a garage',
    );
    fleetOf(w, 'vehicle-1').driver = 'b';
    expect(towProblem(calm, w)).toBeNull();
    expect(towProblem(calm, splitCrew(['a'], {}, convoy()))).toBeNull();
  });
});

describe('drivers and riders', () => {
  it('seats an operator at the wheel, and takes them out of any other seat', () => {
    const w = convoy();
    expect(assignDriver(calm, w, 'vehicle-1', 'b')).toBeNull();
    expect(w.log.at(-1)).toBe('b drives the car.');
    expect(setRiders(calm, w, 'vehicle-1', ['c'])).toBeNull();
    expect(w.log.at(-1)).toBe('c rides in the car.');
    expect(assignDriver(calm, w, 'vehicle-2', 'c')).toBeNull();
    expect(fleetOf(w, 'vehicle-1')).toMatchObject({ driver: 'b', riders: [] });
    expect(fleetOf(w, 'vehicle-2')).toMatchObject({ driver: 'c', riders: [] });
    expect(setRiders(calm, w, 'vehicle-1', ['a'])).toBe('someone has to drive the rig');
    expect(assignDriver(calm, w, 'vehicle-1', 'c')).toBeNull();
    expect(fleetOf(w, 'vehicle-2')).toMatchObject({ driver: null, riders: [] });
    expect(assignDriver(calm, w, 'vehicle-2', 'b')).toBeNull();
    expect(fleetOf(w, 'vehicle-1')).toMatchObject({ driver: 'c', riders: [] });
    expect(assignDriver(calm, w, 'vehicle-2', null)).toBeNull();
    expect(w.log.at(-1)).toBe('No one drives the motorcycle: it’s towed.');
  });

  it('moves a rider to the wheel, and a driver to a seat', () => {
    const w = crewOut(['a', 'b', 'c', 'd']);
    w.fleet = [kept(car)];
    expect(assignDriver(calm, w, 'vehicle-1', 'b')).toBeNull();
    expect(setRiders(calm, w, 'vehicle-1', ['a', 'c', 'd'])).toBe('someone has to drive the rig');
    expect(setRiders(calm, w, 'vehicle-1', ['c', 'd'])).toBeNull();
    expect(w.log.at(-1)).toBe('c, d ride in the car.');
    expect(assignDriver(calm, w, 'vehicle-1', 'c')).toBeNull();
    expect(fleetOf(w, 'vehicle-1')).toMatchObject({ driver: 'c', riders: ['d'] });
    expect(setRiders(calm, w, 'vehicle-1', ['b', 'd'])).toBeNull();
    expect(fleetOf(w, 'vehicle-1')).toMatchObject({ driver: 'c', riders: ['b', 'd'] });
    expect(setRiders(calm, w, 'vehicle-1', [])).toBeNull();
    expect(w.log.at(-1)).toBe('No one rides in the car.');
    expect(setRiders(calm, w, 'vehicle-1', ['d'])).toBeNull();
    expect(assignDriver(calm, w, 'vehicle-1', null)).toBeNull();
    expect(fleetOf(w, 'vehicle-1')).toMatchObject({ driver: null, riders: [] });
  });

  it('says why the seats can’t change', () => {
    const w = convoy();
    expect(driverProblem(calm, w, 'vehicle-9', 'b')).toBe('there’s no such vehicle');
    expect(ridersProblem(calm, w, 'vehicle-9', [])).toBe('there’s no such vehicle');
    expect(ridersProblem(calm, w, 'vehicle-1', ['b'])).toBe('the car needs a driver first');
    expect(ridersProblem(calm, w, 'vehicle-1', [])).toBeNull();
    expect(driverProblem(calm, w, 'vehicle-1', 'x')).toBe('pick operators who are with it');
    expect(assignDriver(calm, w, 'vehicle-1', 'b')).toBeNull();
    expect(ridersProblem(calm, w, 'vehicle-1', ['b'])).toBe('pick operators who are with it');
    expect(ridersProblem(calm, w, 'vehicle-2', [])).toBeNull();
    w.fleet = [kept(car), kept(bike, 'vehicle-2')];
    expect(assignDriver(calm, w, 'vehicle-2', 'b')).toBeNull();
    expect(ridersProblem(calm, w, 'vehicle-2', ['c'])).toBe('the motorcycle seats 1');
    disable(w, 'vehicle-2');
    expect(fleetOf(w, 'vehicle-2')).toMatchObject({ hp: 0, driver: null, riders: [] });
    expect(assignDriver(calm, w, 'vehicle-2', 'b')).toBe(
      'the motorcycle is disabled: a garage repairs it',
    );
    expect(fleetOf(w, 'vehicle-1').hp).toBe(30);
    w.encounter = thugs();
    expect(driverProblem(calm, w, 'vehicle-2', 'b')).toBe('deal with the encounter first');
    const alone = crewOut(['a']);
    alone.fleet = [kept(car)];
    expect(driverProblem(calm, alone, 'vehicle-1', 'a')).toBe('someone has to drive the rig');
  });

  it('keeps someone at the wheel of a party’s vehicle, and lets the party fill it', () => {
    const w = convoy();
    fleetOf(w, 'vehicle-1').driver = 'b';
    splitCrew(['a'], { vehicle: 'vehicle-1' }, w);
    expect(driverProblem(calm, w, 'vehicle-1', null)).toBe('the party needs someone at the wheel');
    expect(driverProblem(calm, w, 'vehicle-1', 'a')).toBe('pick operators who are with it');
    expect(fleetOf(w, 'vehicle-1')).toMatchObject({ driver: 'b', riders: ['c'] });
    expect(assignDriver(calm, w, 'vehicle-1', 'c')).toBeNull();
    expect(fleetOf(w, 'vehicle-1')).toMatchObject({ driver: 'c', riders: [] });
  });

  it('drops an operator from every seat', () => {
    const w = convoy();
    Object.assign(fleetOf(w, 'vehicle-1'), { driver: 'b', riders: ['c'] });
    unseat(w, 'c');
    expect(fleetOf(w, 'vehicle-1')).toMatchObject({ driver: 'b', riders: [] });
    unseat(w, 'b');
    expect(fleetOf(w, 'vehicle-1')).toMatchObject({ driver: null, riders: [] });
  });
});

describe('leaving a vehicle behind', () => {
  it('leaves one with the group for good', () => {
    const w = convoy();
    expect(abandonVehicle(calm, w, 'vehicle-9')).toBe('there’s no such vehicle');
    expect(abandonVehicle(calm, w, 'vehicle-2')).toBeNull();
    expect(w.fleet.map((v) => v.uid)).toEqual(['vehicle-1']);
    expect(w.log.at(-1)).toBe('The crew leaves the motorcycle behind.');
    w.encounter = thugs();
    expect(abandonProblem(w, 'vehicle-1')).toBe('deal with the encounter first');
  });

  it('can’t leave one at the parked rig, and a party that leaves its own goes on foot', () => {
    const w = convoy();
    fleetOf(w, 'vehicle-1').driver = 'b';
    splitCrew(['a'], { vehicle: 'vehicle-1' }, w);
    expect(abandonProblem(w, 'vehicle-2')).toBe('it’s with the rig: go back to it first');
    expect(abandonVehicle(calm, w, 'vehicle-1')).toBeNull();
    expect([w.away?.vehicle, w.fleet.map((v) => v.uid)]).toEqual([null, ['vehicle-2']]);
  });
});
