import { expect, it } from 'vitest';
import { fuelShortfall, scavengeFuel, step } from '../../../../src/game/cwn/wastes/travel.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { ctx, operator } from './helpers.ts';

/** The stock rig (a Large truck: 10 units a day) on the City Edge highway at 15,12. */
function onHighway(fuel: number) {
  const w = newWastesWorld(ctx, [operator('a')], createRng('highway'));
  w.position = { col: 15, row: 12 };
  w.rig.fuel = fuel;
  w.rig.spare = 0;
  return w;
}

const road = { col: 16, row: 12 };
const offRoad = { col: 15, row: 13 };

it('drives along the highway on one road hex of fuel', () => {
  const w = onHighway(1.25);
  expect(step(ctx, w, road, scriptedRng([6]))).toBeNull();
  expect(w.rig.fuel).toBe(0);
});

it('scavenges for an off-road hex the rig can’t reach though a road hex is in reach', () => {
  const w = onHighway(1.25);
  expect(step(ctx, structuredClone(w), offRoad, scriptedRng([]))).toBe('not enough fuel');
  expect(fuelShortfall(ctx, w)).toBe(1.25);
  expect(scavengeFuel(ctx, w, createRng('scavenge'))).toBeNull();
  expect(w.rig.fuel).toBe(2.5);
  expect(fuelShortfall(ctx, w)).toBe(0);
  expect(step(ctx, w, offRoad, scriptedRng([6]))).toBeNull();
});

it('scavenges only the cheapest shortfall when no neighbor is in reach', () => {
  const w = onHighway(1);
  expect(fuelShortfall(ctx, w)).toBe(0.25);
  expect(scavengeFuel(ctx, w, createRng('scavenge'))).toBeNull();
  expect(w.rig.fuel).toBe(1.25);
  expect(w.log.at(-1)).toBe('The crew spends the day scavenging and finds 0.25 fuel.');
  expect(step(ctx, w, road, scriptedRng([6]))).toBeNull();
});

it('offers no scavenging when every neighbor is in reach', () => {
  expect(fuelShortfall(ctx, onHighway(2.5))).toBe(0);
});
