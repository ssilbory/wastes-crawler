import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import {
  driveHome,
  driveProblem,
  leaveRide,
  rideNeeds,
  rideOf,
} from '../../../../src/game/cwn/wastes/ride-home.ts';
import { DAY_SPENT, step } from '../../../../src/game/cwn/wastes/travel.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { byCamp } from '../crawl/raid-helpers.ts';
import { ctx, kept } from './helpers.ts';

const rng = () => createRng('home');
const BURN = 0.5;

/** The party out of the Jackals' camp with its motorcycle, the rig this far down the road. */
function withRide(rows: number, fuel = 2): WastesWorld {
  const w = byCamp();
  const away = w.away as NonNullable<WastesWorld['away']>;
  away.rigAt = { col: 16, row: 4 + rows };
  away.ride = { model: 'motorcycle', hp: 4, fuel, fault: true };
  away.fuel = 1;
  w.steps = 0;
  return w;
}

describe('the vehicle out on the map', () => {
  it('is the party’s, in the camp or out of it', () => {
    const w = withRide(2);
    expect(rideOf(w)).toMatchObject({ model: 'motorcycle' });
    expect(rideNeeds(ctx, w)).toMatchObject({ burn: BURN, need: 2 * BURN, have: 3 });
    expect(rideOf(byCamp())).toBeNull();
  });

  it('keeps the party from walking off without it', () => {
    const w = withRide(2);
    expect(step(ctx, w, { col: 16, row: 5 }, rng())).toBe(
      'the party is in the vehicle: drive it to the rig, or leave it',
    );
  });

  it('drives to the rig on its tank, and waits there to be sold', () => {
    const w = withRide(2, 0.75);
    expect(driveHome(ctx, w, rng())).toBeNull();
    expect([w.away, w.position, w.steps]).toEqual([null, { col: 16, row: 6 }, 2]);
    expect(w.fleet).toEqual([kept({ model: 'motorcycle', hp: 4, fuel: 0, fault: true })]);
    expect(w.log.slice(-2)).toEqual([
      'The party drives the motorcycle to the rig at 16,6.',
      'The party is back at the rig.',
    ]);
  });

  it('stops for the night partway, and drives on the next day', () => {
    const w = withRide(3);
    expect(rideNeeds(ctx, w)?.path).toHaveLength(3);
    w.steps = ctx.content.travel.stepsPerDay - 1;
    expect(driveHome(ctx, w, rng())).toBeNull();
    expect(w.log.at(-1)).toBe('Night falls with the motorcycle 2 hexes from the rig.');
    expect(driveHome(ctx, w, rng())).toBe(DAY_SPENT);
    w.steps = ctx.content.travel.stepsPerDay - 1;
    expect(driveHome(ctx, w, rng())).toBeNull();
    expect(w.log.at(-1)).toBe('Night falls with the motorcycle 1 hex from the rig.');
    w.steps = 0;
    expect(driveHome(ctx, w, rng())).toBeNull();
    expect(w.away).toBeNull();
  });

  it('keeps clear of the other camps, and says so when no way does', () => {
    const w = withRide(2);
    (w.away as NonNullable<WastesWorld['away']>).rigAt = { col: 3, row: 15 };
    expect(rideNeeds(ctx, w)?.path).not.toBeNull();
    w.leads = [...w.leads, 'rust-saints-yard'];
    expect(rideNeeds(ctx, w)?.path).toBeNull();
    expect(driveProblem(ctx, w)).toBe('there’s no way to the rig that keeps clear of the camps');
    expect(driveHome(ctx, w, rng())).toBe(
      'there’s no way to the rig that keeps clear of the camps',
    );
  });

  it('is towed home by the party’s kept vehicle, on its tank', () => {
    const w = withRide(2, 0);
    const away = w.away as NonNullable<WastesWorld['away']>;
    w.fleet = [{ ...kept({ model: 'car', hp: 30, fuel: 3, fault: false }), driver: 'b' }];
    away.vehicle = 'vehicle-1';
    const needs = rideNeeds(ctx, w);
    expect(needs).toMatchObject({ have: 4 });
    expect(driveHome(ctx, w, rng())).toBeNull();
    expect(w.away).toBeNull();
    expect(w.fleet.map((v) => [v.uid, v.model, v.fuel])).toEqual([
      ['vehicle-1', 'car', 3 - 2 * (needs?.burn ?? 0)],
      ['vehicle-2', 'motorcycle', 0],
    ]);
  });

  it('can’t be towed by the party’s vehicle while it’s disabled or has no one at the wheel', () => {
    const w = withRide(2, 0);
    w.fleet = [{ ...kept({ model: 'car', hp: 0, fuel: 3, fault: false }), driver: null }];
    (w.away as NonNullable<WastesWorld['away']>).vehicle = 'vehicle-1';
    expect(driveProblem(ctx, w)).toBe('the car is disabled and can’t tow it');
    (w.fleet[0] as WastesWorld['fleet'][number]).hp = 30;
    expect(driveHome(ctx, w, rng())).toBe('the party needs someone at the wheel of the car');
  });

  it('waits on an encounter, and stops if the road ends the game', () => {
    const w = withRide(2);
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(driveHome(ctx, w, rng())).toBe('deal with the encounter first');
    const lost = withRide(2);
    lost.crew = lost.crew.filter((o) => o.id === 'b');
    lost.infected = ['b'];
    lost.strain = { b: 100 };
    lost.steps = 1;
    expect(driveHome(ctx, lost, rng())).toBeNull();
    expect(lost.over).toBe(true);
  });

  it('can be left by the road', () => {
    expect(leaveRide(ctx, byCamp())).toBe('the party has no vehicle');
    const w = withRide(2);
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(leaveRide(ctx, w)).toBe('deal with the encounter first');
    w.encounter = null;
    expect(leaveRide(ctx, w)).toBeNull();
    expect(w.away?.ride).toBeNull();
    expect(w.log.at(-1)).toBe('The party leaves the motorcycle by the road.');
  });
});
