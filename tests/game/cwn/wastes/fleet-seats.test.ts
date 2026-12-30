import { describe, expect, it } from 'vitest';
import type { FleetVehicle, WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import {
  aceOffers,
  aceStripProblem,
  buildAceMod,
} from '../../../../src/game/cwn/wastes/ace-mod.ts';
import { assignDriver, setRiders } from '../../../../src/game/cwn/wastes/fleet.ts';
import { leaveRig } from '../../../../src/game/cwn/wastes/leave.ts';
import { removeMod, stripAceMod } from '../../../../src/game/cwn/wastes/strip.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { kept, tinyCtx } from './helpers.ts';
import { shop, tech } from './mod-helpers.ts';

const car = { model: 'car', hp: 30, fuel: 5, fault: false };
const carOf = (w: WastesWorld) => w.fleet[0] as FleetVehicle;
const rng = () => createRng('seats');
const FULL = '6 have seats in the car, and it would seat 5: take a rider out first';

/** Eight at the garage: the Ace Driver a at a car's wheel and five riding, one more than it seats. */
function convoy(patch: Partial<FleetVehicle>): WastesWorld {
  const foci = [{ id: 'ace-driver', level: 2 }];
  const others = ['b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => tech(id, 1));
  const w = shop([tech('a', 1, { foci, skills: { drive: 1 } }), ...others]);
  w.fleet = [{ ...kept(car), driver: 'a', riders: ['b', 'c', 'd', 'e', 'f'], ...patch }];
  return w;
}

describe('the seats of a kept vehicle with more aboard than it would hold (CWN 3.9.0, 3.9.4)', () => {
  it('keep a lapsed Extra Seating on a broken-down one until a rider gets out', () => {
    const w = convoy({ mods: ['extra-seating'], backlog: { 'extra-seating': 7 } });
    const strip = () => removeMod(tinyCtx, w, 'extra-seating', rng(), 'vehicle-1');
    expect(strip()).toBe(FULL);
    expect(setRiders(tinyCtx, w, 'vehicle-1', ['b', 'c', 'd', 'e'])).toBeNull();
    expect(strip()).toBeNull();
    expect(carOf(w)).toMatchObject({ mods: [], driver: 'a', riders: ['b', 'c', 'd', 'e'] });
  });

  it('keep an Ace Driver’s, broken down or not, from being stripped or swapped', () => {
    for (const lapsed of [{}, { mods: ['engine-1'], backlog: { 'engine-1': 7 } }]) {
      const w = convoy({ ace: { mod: 'extra-seating', driver: 'a' }, ...lapsed });
      const swap = () => buildAceMod(tinyCtx, w, 'chassis-1', 'scrap', rng(), 'vehicle-1');
      expect([aceStripProblem(tinyCtx, w, 'vehicle-1'), swap()]).toEqual([FULL, FULL]);
      expect(setRiders(tinyCtx, w, 'vehicle-1', ['b', 'c', 'd', 'e'])).toBeNull();
      expect(
        aceOffers(tinyCtx, w, 'vehicle-1').find((o) => o.mod.id === 'chassis-1'),
      ).toMatchObject({ problem: null });
      expect(stripAceMod(tinyCtx, w, rng(), 'vehicle-1')).toBeNull();
      expect(carOf(w)).not.toHaveProperty('ace');
    }
  });

  it('send a party that fills its vehicle back to the rig first', () => {
    const w = convoy({ mods: ['extra-seating'], driver: null, riders: [] });
    expect(leaveRig(tinyCtx, w, { stay: ['g', 'h'], vehicle: 'vehicle-1' })).toBeNull();
    expect(removeMod(tinyCtx, w, 'extra-seating', rng(), 'vehicle-1')).toBe(
      '6 ride in the car, and it would seat 5: get back in the rig first',
    );
  });

  it('let anyone out while it’s still over its seats, but no one in', () => {
    const w = convoy({ mods: ['extra-seating'], backlog: { 'extra-seating': 7 } });
    carOf(w).riders = ['b', 'c', 'd', 'e', 'f', 'g'];
    expect(setRiders(tinyCtx, w, 'vehicle-1', ['b', 'c', 'd', 'e', 'f'])).toBeNull();
    expect(setRiders(tinyCtx, w, 'vehicle-1', ['b', 'c', 'd', 'e', 'g'])).toBe('the car seats 5');
    // A rider takes the wheel, and the one who had it gets out.
    expect(assignDriver(tinyCtx, w, 'vehicle-1', 'b')).toBeNull();
    expect(carOf(w)).toMatchObject({ driver: 'b', riders: ['c', 'd', 'e', 'f'] });
  });
});
