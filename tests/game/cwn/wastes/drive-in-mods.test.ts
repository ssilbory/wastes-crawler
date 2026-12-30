import { describe, expect, it } from 'vitest';
import type { FleetVehicle, WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import {
  afterDriveIn,
  driveIn,
  driveInCost,
  driveInProblem,
} from '../../../../src/game/cwn/wastes/drive-in.ts';
import { beginFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import { startWeighing, threatKey } from '../../../../src/game/cwn/wastes/threat.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { JACKALS } from '../crawl/raid-helpers.ts';
import { beside, fight, inCar, jackals } from './drive-in-helpers.ts';
import { ctx, kept } from './helpers.ts';

const car = { model: 'car', hp: 30, fuel: 5, fault: false };
const carOf = (w: WastesWorld) => w.fleet[0] as FleetVehicle;

/** The rig beside the camp with a car, b at its wheel. */
function convoy(patch: Partial<FleetVehicle> = {}): WastesWorld {
  const w = beside();
  w.fleet = [{ ...kept(car), driver: 'b', ...patch }];
  return w;
}

/** The car's numbers in the fight that driving in starts. */
function inFight(w: WastesWorld) {
  expect(driveIn(ctx, w, JACKALS)).toBeNull();
  const b = beginFight(ctx, w, createRng('fight'));
  return b.combatants.find((c) => c.id === 'fleet-vehicle-1');
}

describe('a kept vehicle’s mods in a vehicle raid', () => {
  it('count in the fight, for the convoy’s car and for a party’s', () => {
    const plain = inFight(convoy());
    const mods = ['augmented-armor', 'upgraded-speed'];
    const raised = { armor: (plain?.armor ?? 0) + 3, speed: (plain?.speed ?? 0) + 1 };
    expect(inFight(convoy({ mods }))).toMatchObject(raised);
    const party = inCar();
    Object.assign(carOf(party), { mods });
    expect(inFight(party)).toMatchObject(raised);
    expect(inFight(convoy({ mods, backlog: { 'augmented-armor': 1 } }))).toMatchObject({
      armor: plain?.armor,
      speed: raised.speed,
    });
  });

  it('make the odds weigh again when one goes on, lapses, or its Ace changes seats', () => {
    const key = (w: WastesWorld) => threatKey(afterDriveIn(ctx, w, JACKALS) as WastesWorld);
    const mods = ['augmented-armor'];
    const aceMod = { mod: 'chassis-1', driver: 'b' };
    const keys = [
      convoy(),
      convoy({ mods }),
      convoy({ mods, backlog: { 'augmented-armor': 1 } }),
      convoy({ ace: aceMod }),
      convoy({ ace: aceMod, driver: 'a' }),
    ].map(key);
    expect(new Set(keys).size).toBe(keys.length);
    const w = afterDriveIn(ctx, convoy({ mods }), JACKALS) as WastesWorld;
    expect(startWeighing(ctx, w, 1)?.inputs.fleet).toEqual(w.fleet);
  });

  it('burn the car’s fuel at its size’s rate, and none once it has broken down', () => {
    const fuel = (patch: Partial<FleetVehicle>) => driveInCost(ctx, convoy(patch), jackals).fuel;
    const mods = ['supplementary-tanks'];
    expect(fuel({ mods, fuel: 15 })).toBe(fuel({}));
    expect(fuel({ mods, backlog: { 'supplementary-tanks': 7 } })).toBe(fuel({ driver: null }));
    const party = inCar();
    Object.assign(carOf(party), { mods, backlog: { 'supplementary-tanks': 7 } });
    expect(driveInProblem(ctx, party, JACKALS)).toBe(
      'the car has broken down: a mod went a week without upkeep',
    );
  });

  it('leave a vehicle the camp hands over with none of its own', () => {
    const w = convoy({ mods: ['augmented-armor'] });
    fight(w, 'party', [], false, { status: 'up', hp: 5 });
    expect(w.fleet).toHaveLength(2);
    expect(w.fleet[1]).toMatchObject({ model: 'motorcycle', mods: [], factory: [], backlog: {} });
    expect(w.fleet[1]).not.toHaveProperty('ace');
    expect(carOf(w).mods).toEqual(['augmented-armor']);
  });
});
