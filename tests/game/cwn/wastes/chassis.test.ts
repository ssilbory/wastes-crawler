import { describe, expect, it } from 'vitest';
import {
  dailyOf,
  factorySlotsOf,
  fittedOf,
  fittedTankOf,
  hasVehicle,
  hostName,
  hostOf,
  hostStats,
  keptVehicle,
  loadoutOf,
  tankOf,
  workingOf,
} from '../../../../src/game/cwn/wastes/chassis.ts';
import { kept, tinyCtx } from './helpers.ts';
import { shop, tech } from './mod-helpers.ts';

const car = { model: 'car', hp: 30, fuel: 5, fault: false };

/** A tech on a rig with no mods, and a car in the fleet. */
function convoy() {
  const w = shop([tech('a', 1)]);
  w.fleet = [kept(car, 'vehicle-1')];
  return w;
}

describe('the vehicles that take mods (CWN 3.9.0, 3.9.4)', () => {
  it('finds the rig or a kept vehicle by ref, and names it', () => {
    const w = convoy();
    expect(hostOf(w, 'rig')).toBe(w.rig);
    expect(hostOf(w, 'vehicle-1')).toBe(w.fleet[0]);
    expect([keptVehicle(w, 'rig'), keptVehicle(w, 'gone')]).toEqual([null, null]);
    expect([hasVehicle(w, 'rig'), hasVehicle(w, 'vehicle-1'), hasVehicle(w, 'gone')]).toEqual([
      true,
      true,
      false,
    ]);
    expect([hostName(tinyCtx, w, 'rig'), hostName(tinyCtx, w, 'vehicle-1')]).toEqual([
      'the rig',
      'the car',
    ]);
    expect(() => hostOf(w, 'gone')).toThrow('the crew has no vehicle gone');
    expect(() => loadoutOf(tinyCtx, undefined, 'vehicle-1')).toThrow();
  });

  it('reads a kept vehicle’s loadout, numbers, and tank as the rig’s', () => {
    const w = convoy();
    expect(loadoutOf(tinyCtx, w, 'vehicle-1')).toEqual({
      model: 'car',
      fittings: [],
      weapons: [],
    });
    expect(loadoutOf(tinyCtx, undefined).model).toBe(tinyCtx.rules.vehicles.rig.model);
    expect(hostStats(tinyCtx, w, 'vehicle-1')).toMatchObject({ hp: 30, armor: 6 });
    const units = tinyCtx.content.fuel.tankUnits;
    expect([dailyOf(tinyCtx, w, 'vehicle-1'), dailyOf(tinyCtx)]).toEqual([
      units.medium,
      units.large,
    ]);
    const v = hostOf(w, 'vehicle-1');
    v.mods = ['supplementary-tanks', 'augmented-armor'];
    v.backlog = { 'supplementary-tanks': 2 };
    expect(workingOf(w, 'vehicle-1')).toEqual(['augmented-armor']);
    expect(hostStats(tinyCtx, w, 'vehicle-1').armor).toBeGreaterThan(6);
    expect(tankOf(tinyCtx, w, 'vehicle-1')).toBe(units.medium);
    expect(fittedTankOf(tinyCtx, w, 'vehicle-1')).toBe(units.medium * 3);
  });

  it('places factory mods first-come, and lists the free mod last', () => {
    const h = { mods: ['engine-1', 'chassis-1', 'engine-1'], factory: ['engine-1', 'gone'] };
    expect([...factorySlotsOf(h)]).toEqual([0]);
    expect(fittedOf({ mods: ['engine-1'], ace: { mod: 'extra-seating', driver: 'a' } })).toEqual([
      'engine-1',
      'extra-seating',
    ]);
    expect(fittedOf({ mods: ['engine-1'] })).toEqual(['engine-1']);
  });
});
