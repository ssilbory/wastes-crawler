import { describe, expect, it } from 'vitest';
import type { FleetVehicle, WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { aboardOf, workingOf } from '../../../../src/game/cwn/wastes/chassis.ts';
import { rigHands, towProblem } from '../../../../src/game/cwn/wastes/fleet.ts';
import { leaveProblem, leaveRig } from '../../../../src/game/cwn/wastes/leave.ts';
import { rigFights } from '../../../../src/game/cwn/wastes/party-side.ts';
import { driveProblem } from '../../../../src/game/cwn/wastes/ride-home.ts';
import { upkeep } from '../../../../src/game/cwn/wastes/upkeep.ts';
import { fleetRows } from '../../../../src/render/fleet-view.ts';
import { leaveView } from '../../../../src/render/wastes-split.ts';
import { kept } from './helpers.ts';
import { tech } from './mod-helpers.ts';
import { away, calm, crewOut } from './split-helpers.ts';

const car = { model: 'car', hp: 30, fuel: 5, fault: false };
const bike = { model: 'motorcycle', hp: 10, fuel: 2, fault: false };
const STOPPED = 'the car has broken down: a mod went a week without upkeep';
const lapsed = { mods: ['engine-1'], backlog: { 'engine-1': 7 } };

/** Two operators beside the rig, and a car driven by a. */
function convoy(patch: Partial<FleetVehicle> = {}): WastesWorld {
  const w = crewOut(['a', 'b']);
  w.fleet = [{ ...kept(car), driver: 'a', ...patch }];
  return w;
}

describe('a kept vehicle a week without upkeep (CWN 2.8.3; Sam’s calls)', () => {
  it('carries no one: its driver rides in the rig, and can take its wheel', () => {
    const w = convoy(lapsed);
    w.rig.ace = { mod: 'chassis-1', driver: 'a' };
    expect([aboardOf(w, 'vehicle-1'), aboardOf(w, 'rig')]).toEqual([[], ['a', 'b']]);
    expect(workingOf(w, 'rig')).toContain('chassis-1');
    w.crew = w.crew.filter((o) => o.id === 'a');
    expect([rigHands(w).map((o) => o.id), rigFights(w), towProblem(calm, w)]).toEqual([
      ['a'],
      true,
      null,
    ]);
  });

  it('says broken-down vehicles are why there is too much to tow', () => {
    const w = convoy(lapsed);
    w.fleet = [...w.fleet, kept(car, 'vehicle-2')];
    expect(towProblem(calm, w)).toMatch(/^2 vehicles have no driver or have broken down and/);
  });

  it('can’t take a party out, or tow a stolen vehicle home', () => {
    const w = convoy(lapsed);
    const leaving = { stay: ['b'], vehicle: 'vehicle-1' };
    expect(leaveProblem(calm, w, leaving)).toBe(STOPPED);
    expect(leaveView(calm, w, { stay: ['b'] }).vehicles).toEqual([]);
    Object.assign(w.fleet[0] as FleetVehicle, { backlog: {} });
    expect(leaveView(calm, w, { stay: ['b'] }).vehicles).toEqual([
      { uid: 'vehicle-1', name: 'Car' },
    ]);
    expect(leaveRig(calm, w, leaving)).toBeNull();
    away(w).ride = bike;
    expect(driveProblem(calm, w)).toBeNull();
    Object.assign(w.fleet[0] as FleetVehicle, lapsed);
    expect(driveProblem(calm, w)).toBe(STOPPED);
  });

  it('says what stopped it, with the convoy or a party, until a tech keeps the mod up', () => {
    const w = convoy(lapsed);
    const row = () => fleetRows(calm, w)[0];
    expect(row()?.line).toBe('Car · 30/30 HP · broken down, towed');
    expect(row()?.text).toContain(
      'Broken down: a mod went a week without upkeep. It runs again once a tech keeps the mod up or it’s stripped.',
    );
    expect(row()?.text.at(-1)).toBe('a drives it once it runs again.');
    w.away = { ...away(partyOut()), vehicle: 'vehicle-1' };
    expect(row()?.line).toBe('Car · 30/30 HP · broken down, with the party');
    w.away = null;
    w.crew = [tech('a', 1, { skills: { drive: 1 } }), tech('b', 0)];
    upkeep(calm, w);
    expect(row()?.line).toBe('Car · 30/30 HP · driven');
  });
});

/** A crew with a out on foot, for its split. */
function partyOut(): WastesWorld {
  const w = crewOut(['a', 'b']);
  expect(leaveRig(calm, w, { stay: ['b'] })).toBeNull();
  return w;
}

describe('the seats an Ace Driver’s free mod adds (CWN 1.6.1, 3.9.4)', () => {
  it('count for a party leaving with that Ace, and not without', () => {
    const w = crewOut(['a', 'b', 'c', 'd']);
    w.fleet = [{ ...kept(bike), ace: { mod: 'extra-seating', driver: 'a' } }];
    const seats = (stay: string[]) => leaveProblem(calm, w, { stay, vehicle: 'vehicle-1' });
    expect(seats(['c', 'd'])).toBeNull();
    expect(seats(['a', 'd'])).toBe('the motorcycle seats 1');
    expect(leaveView(calm, w, { stay: ['c', 'd'], vehicle: 'vehicle-1' }).notes[1]).toMatch(
      /seats 2,/,
    );
  });
});
