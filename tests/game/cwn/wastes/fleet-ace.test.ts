import { describe, expect, it } from 'vitest';
import type { Operator, WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import {
  aceOffers,
  aceStripProblem,
  buildAceMod,
} from '../../../../src/game/cwn/wastes/ace-mod.ts';
import { aboardOf, workingOf } from '../../../../src/game/cwn/wastes/chassis.ts';
import { removeMod, stripAceMod } from '../../../../src/game/cwn/wastes/strip.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { kept, tinyCtx } from './helpers.ts';
import { shop, tech } from './mod-helpers.ts';

const ace = (id: string, patch: Partial<Operator> = {}) =>
  tech(id, 1, { foci: [{ id: 'ace-driver', level: 2 }], skills: { drive: 1 }, ...patch });
const car = { model: 'car', hp: 30, fuel: 5, fault: false };
const rng = () => createRng('ace');

/** An Ace Driver and a tech at the garage, with a car in the fleet. */
function convoy(): WastesWorld {
  const w = shop([ace('a'), tech('b', 1)]);
  w.fleet = [kept(car, 'vehicle-1')];
  return w;
}
const carOf = (w: WastesWorld) => w.fleet[0] as WastesWorld['fleet'][number];

describe('Ace Driver 2’s free mod on each vehicle (CWN 1.6.1; Sam’s calls)', () => {
  it('goes on once per vehicle, the rig’s and the car’s apart', () => {
    const w = convoy();
    expect(aceOffers(tinyCtx, w, 'gone')).toEqual([]);
    expect(buildAceMod(tinyCtx, w, 'chassis-1', 'scrap', rng(), 'gone')).toBe(
      'there’s no such vehicle',
    );
    expect(buildAceMod(tinyCtx, w, 'chassis-1', 'scrap', rng(), 'vehicle-1')).toBeNull();
    expect(buildAceMod(tinyCtx, w, 'engine-1', 'scrap', rng())).toBeNull();
    expect(carOf(w).ace).toEqual({ mod: 'chassis-1', driver: 'a' });
    expect(w.rig.ace).toEqual({ mod: 'engine-1', driver: 'a' });
    expect(w.log).toContain('a builds Chassis I onto the car for free: 4 days, $2000 of rent.');
    const offer = aceOffers(tinyCtx, w, 'vehicle-1').find((o) => o.mod.id === 'chassis-1');
    expect(offer).toBeUndefined();
  });

  it('works only while its Ace is aboard: at the wheel or riding, not towed', () => {
    const w = convoy();
    carOf(w).ace = { mod: 'chassis-1', driver: 'a' };
    w.rig.ace = { mod: 'engine-1', driver: 'a' };
    // Towed, no one is aboard the car; the Ace is in the rig.
    expect(aboardOf(w, 'vehicle-1')).toEqual([]);
    expect([workingOf(w, 'vehicle-1'), workingOf(w, 'rig')]).toEqual([[], ['engine-1']]);
    carOf(w).driver = 'b';
    carOf(w).riders = ['a'];
    expect(workingOf(w, 'vehicle-1')).toEqual(['chassis-1']);
    expect(aboardOf(w, 'rig')).toEqual([]);
    expect(workingOf(w, 'rig')).toEqual([]);
    carOf(w).driver = 'a';
    carOf(w).riders = [];
    expect([workingOf(w, 'vehicle-1'), aboardOf(w, 'rig')]).toEqual([['chassis-1'], ['b']]);
  });

  it('comes off a kept vehicle in a day, as the rig’s does', () => {
    const w = convoy();
    expect(aceStripProblem(tinyCtx, w, 'vehicle-1')).toBe('the car has no such mod');
    carOf(w).ace = { mod: 'chassis-1', driver: 'a' };
    carOf(w).mods = ['engine-1'];
    carOf(w).paid = [2];
    expect(stripAceMod(tinyCtx, w, rng(), 'vehicle-1')).toBeNull();
    expect(carOf(w)).not.toHaveProperty('ace');
    expect(w.log).toContain('The crew spends the day stripping Chassis I off the car.');
    expect(removeMod(tinyCtx, w, 'engine-1', rng(), 'vehicle-1')).toBeNull();
    expect(carOf(w).mods).toEqual([]);
    expect(w.stash.components).toBe(6);
    expect(
      w.log.some((l) => l.startsWith('The crew spends the day stripping Engine I off the car')),
    ).toBe(true);
  });
});
