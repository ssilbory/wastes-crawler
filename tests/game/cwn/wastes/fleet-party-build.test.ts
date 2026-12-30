import { describe, expect, it } from 'vitest';
import type { FleetVehicle, WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { aceOffers, buildAceMod } from '../../../../src/game/cwn/wastes/ace-mod.ts';
import { hostOf, hostStats } from '../../../../src/game/cwn/wastes/chassis.ts';
import { fleetPrice, sellVehicle } from '../../../../src/game/cwn/wastes/fleet-garage.ts';
import { buildMod } from '../../../../src/game/cwn/wastes/garage.ts';
import { leaveRig } from '../../../../src/game/cwn/wastes/leave.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { kept } from './helpers.ts';
import { tech } from './mod-helpers.ts';
import { calm, rough } from './split-helpers.ts';

const car = { model: 'car', hp: 30, fuel: 5, fault: false };
const rng = () => createRng('party-build');
const carOf = (w: WastesWorld) => w.fleet[0] as FleetVehicle;
const ace = (id: string) =>
  tech(id, 1, { foci: [{ id: 'ace-driver', level: 2 }], skills: { drive: 1 } });

/** An Ace Driver out in the car at the garage, and b with the rig on open ground. */
function out(): WastesWorld {
  const w = newWastesWorld(calm, [ace('a'), tech('b', 1)], rng());
  const garage = { ...w.position };
  w.position = { col: 3, row: 2 };
  w.fleet = [{ ...kept(car), driver: 'a' }, kept(car, 'vehicle-2')];
  expect(leaveRig(calm, w, { stay: ['b'], vehicle: 'vehicle-1' })).toBeNull();
  w.position = garage;
  Object.assign(w.away?.finds as object, { scrap: 5000, components: 3 });
  return w;
}

describe('a party working on its own vehicle at a garage', () => {
  it('builds with the rig parked elsewhere, then faces the foes who came to it', () => {
    const w = out();
    expect(buildMod(rough, w, 'extra-seating', 'scrap', rng(), 'vehicle-1')).toBeNull();
    expect(carOf(w).mods).toEqual(['extra-seating']);
    expect(w.away?.nights).toBeGreaterThan(1);
    expect([w.encounter?.group, w.away?.rigEncounter]).toEqual(['rig', null]);
    expect(w.log.at(-1)).toMatch(/Extra Seating is done\.$/);
  });

  it('finishes an Ace’s free mod though the fight at the rig comes up', () => {
    const w = out();
    expect(buildAceMod(rough, w, 'extra-seating', 'scrap', rng(), 'vehicle-1')).toBeNull();
    expect(carOf(w).ace).toEqual({ mod: 'extra-seating', driver: 'a' });
    expect(w.encounter?.group).toBe('rig');
  });

  it('loses the work with the vehicle if the party turns before the end', () => {
    for (const build of [buildMod, buildAceMod]) {
      const w = out();
      Object.assign(w, { infected: ['a'], strain: { a: 100 } });
      expect(build(calm, w, 'extra-seating', 'scrap', rng(), 'vehicle-1')).toBeNull();
      expect([w.away, w.fleet.map((v) => v.uid)]).toEqual([null, ['vehicle-2']]);
      expect(w.log.at(-1)).toMatch(/The work is lost with Car 1\.$/);
    }
  });

  it('offers its Ace’s free mod only for the vehicle it’s in', () => {
    const w = out();
    const problem = (ref: string) =>
      aceOffers(calm, w, ref).find((o) => o.mod.id === 'extra-seating')?.problem;
    expect(problem('vehicle-1')).toBeNull();
    expect(problem('vehicle-2')).toBe('it’s with the rig: go back to it first');
    expect(problem('rig')).toMatch(/^the rig is parked at /);
  });
});

describe('a vehicle’s hit points and price with mods', () => {
  it('drops the rig and a kept vehicle to the lower maximum of Ultralight Components (3.9.4)', () => {
    for (const build of [buildMod, buildAceMod])
      for (const ref of ['rig', 'vehicle-1']) {
        const foci = [{ id: 'ace-driver', level: 2 }];
        const w = newWastesWorld(calm, [tech('a', 2, { foci, skills: { drive: 1 } })], rng());
        Object.assign(w.stash, { scrap: 50_000, components: 3 });
        w.rig.mods = [];
        w.fleet = [kept(car)];
        const before = hostOf(w, ref).hp;
        expect(build(calm, w, 'ultralight-components', 'scrap', rng(), ref)).toBeNull();
        const { hp } = hostStats(calm, w, ref, ['ultralight-components']);
        expect(hp).toBeLessThan(before);
        expect(hostOf(w, ref).hp).toBe(hp);
      }
  });

  it('sells for its share of all the hit points its mods let it have, the mods free', () => {
    const w = newWastesWorld(calm, [tech('a', 1), tech('b', 1)], rng());
    w.fleet = [
      { ...kept(car), mods: ['reinforced-chassis'], backlog: { 'reinforced-chassis': 1 } },
    ];
    // 25% more than the car's 30, rounded up, though the mod has lapsed.
    carOf(w).hp = 38;
    expect(fleetPrice(calm, w, carOf(w))).toBe(1250);
    carOf(w).hp = 19;
    expect(fleetPrice(calm, w, carOf(w))).toBe(625);
    expect(sellVehicle(calm, w, 'vehicle-1')).toBeNull();
    expect(w.log.at(-1)).toBe('The garage buys the car for $625.');
  });
});
