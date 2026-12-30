import { expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { leaveRig } from '../../../../src/game/cwn/wastes/leave.ts';
import { lowFuel, nearestPump } from '../../../../src/game/cwn/wastes/low-fuel.ts';
import { route, stepsFrom, viewOf } from '../../../../src/game/cwn/wastes/map.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { lowFuelWarning } from '../../../../src/render/wastes-info.ts';
import { hexSteps } from '../../../../src/rules/cwn/wastes.ts';
import { hexKey } from '../../../../src/rules/hex.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { ctx, kept, operator, tiny, tinyCtx } from './helpers.ts';

/** A new game with every hex of the City Edge seen. */
const fresh = () => {
  const w = newWastesWorld(ctx, [operator('a')], createRng('low'));
  const view = viewOf(ctx.content, 'city-edge');
  w.explored['city-edge'] = Array.from({ length: view.width * view.height }, (_, i) =>
    hexKey({ col: i % view.width, row: Math.floor(i / view.width) }),
  );
  return w;
};

it('finds the quickest drive to every hex, as the route planner does', () => {
  const view = viewOf(ctx.content, 'city-edge');
  const from = { col: 12, row: 7 };
  const steps = stepsFrom(view, from, ctx.content.travel);
  expect(steps.get(hexKey(from))).toBe(0);
  for (const to of [
    { col: 14, row: 12 },
    { col: 25, row: 18 },
    { col: 2, row: 12 },
    { col: 20, row: 4 },
  ]) {
    const path = route(view, from, to, ctx.content.travel) ?? [];
    const cost = path.reduce(
      (n, h) => n + hexSteps(view.danger(h) === 'road', ctx.content.travel),
      0,
    );
    expect(steps.get(hexKey(to))).toBe(cost);
  }
  expect(steps.has('0,0')).toBe(false);
});

it('reaches nothing past impassable land', () => {
  const walled = {
    ...tiny,
    maps: tiny.maps.map((m) => ({ ...m, terrain: ['MMM', 'MpM', 'MMM'] })),
  };
  const steps = stepsFrom(viewOf(walled, 'tiny'), { col: 1, row: 1 }, tiny.travel);
  expect([...steps.keys()]).toEqual(['1,1']);
});

it('picks the settlement selling fuel the rig reaches on the least fuel', () => {
  const w = fresh();
  w.position = { col: 16, row: 12 };
  // Two highway hexes west to Rustwater: a quarter of the truck's 10-unit day.
  expect(nearestPump(ctx, w)).toMatchObject({ site: { name: 'Rustwater' }, need: 2.5 });
  w.position = { col: 20, row: 4 };
  expect(nearestPump(ctx, w)).toMatchObject({ site: { name: 'Sawtooth Market' }, need: 0 });
});

it('warns when the tank and the jerrycans won’t reach the nearest pump', () => {
  const w = fresh();
  w.position = { col: 16, row: 12 };
  w.rig.fuel = 1.5;
  w.rig.spare = 1;
  expect(lowFuel(ctx, w)).toBeNull();
  expect(lowFuelWarning(ctx, w)).toBeNull();
  w.rig.spare = 0.9;
  expect(lowFuel(ctx, w)).toMatchObject({ need: 2.5, carried: 2.4 });
  expect(lowFuelWarning(ctx, w)).toBe('Low fuel: 2.4 aboard, 2.5 to reach Rustwater.');
  w.rig.spare = 0.97;
  expect(lowFuelWarning(ctx, w)).toBe('Low fuel: 2.4 aboard, 2.5 to reach Rustwater.');
  w.rig.spare = 0.9999999;
  expect(lowFuelWarning(ctx, w)).toBe('Low fuel: 2.4 aboard, 2.5 to reach Rustwater.');
  w.position = { col: 14, row: 12 };
  w.rig.fuel = w.rig.spare = 0;
  expect(lowFuel(ctx, w)).toBeNull();
});

it('says nothing on a map with no pump the rig can reach', () => {
  const w = newWastesWorld(tinyCtx, [operator('a')], createRng('low'));
  w.map = 'other';
  w.position = { col: 0, row: 0 };
  w.rig.fuel = w.rig.spare = 0;
  expect(nearestPump(tinyCtx, w)).toBeNull();
  expect(lowFuelWarning(tinyCtx, w)).toBeNull();
});

it('counts only pumps the crew has seen', () => {
  const w = fresh();
  w.position = { col: 16, row: 12 };
  w.rig.fuel = w.rig.spare = 0;
  w.explored['city-edge'] = (w.explored['city-edge'] ?? []).filter((k) => k !== '14,12');
  expect(nearestPump(ctx, w)?.site.name).not.toBe('Rustwater');
  w.explored['city-edge'] = ['16,12'];
  expect(nearestPump(ctx, w)).toBeNull();
  expect(lowFuelWarning(ctx, w)).toBeNull();
});

it('counts the driven kept vehicles’ tanks, and a party’s own vehicle', () => {
  const w = fresh();
  w.crew.push(operator('b'));
  w.position = { col: 16, row: 12 };
  w.rig.fuel = 10;
  w.rig.spare = 0;
  w.fleet = [{ ...kept({ model: 'car', hp: 30, fuel: 0, fault: false }), driver: 'b' }];
  expect(lowFuel(ctx, w)).toMatchObject({ carried: 10, short: 1.25 });
  (w.fleet[0] as WastesWorld['fleet'][number]).fuel = 5;
  expect(lowFuel(ctx, w)).toBeNull();
  expect(leaveRig(ctx, w, { stay: ['a'], vehicle: 'vehicle-1' })).toBeNull();
  (w.fleet[0] as WastesWorld['fleet'][number]).fuel = 1;
  expect(lowFuel(ctx, w)).toMatchObject({ need: 1.25, carried: 1, short: 0.25 });
});

it('says nothing to a party on foot while a fight waits at the parked rig', () => {
  const w = fresh();
  w.crew.push(operator('b'));
  w.position = { col: 18, row: 12 };
  w.rig.fuel = 10;
  w.rig.spare = 2;
  expect(lowFuel(ctx, w)).toBeNull();
  expect(leaveRig(ctx, w, { stay: ['a'] })).toBeNull();
  const waiting = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
  w.encounter = { ...waiting, group: 'rig' };
  expect(nearestPump(ctx, w)).toBeNull();
  expect(lowFuelWarning(ctx, w)).toBeNull();
});

it('counts a party’s vehicle, not the parked rig, while a fight waits there', () => {
  const w = fresh();
  w.crew.push(operator('b'));
  w.position = { col: 16, row: 12 };
  w.fleet = [{ ...kept({ model: 'car', hp: 30, fuel: 1, fault: false }), driver: 'b' }];
  expect(leaveRig(ctx, w, { stay: ['a'], vehicle: 'vehicle-1' })).toBeNull();
  const waiting = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
  w.encounter = { ...waiting, group: 'rig' };
  expect(lowFuel(ctx, w)).toMatchObject({ need: 1.25, carried: 1, short: 0.25 });
});
