import { describe, expect, it } from 'vitest';
import type { Vehicle } from '../../../src/data/schemas/cwn/index.ts';
import { modEffects, modsOf } from '../../../src/game/cwn/vehicle-mods.ts';
import { vehicleStats } from '../../../src/game/cwn/vehicles.ts';
import { cwn, rules } from './fixture.ts';

const model = (id: string) => cwn.vehicles.find((v) => v.id === id) as Vehicle;
const stats = (id: string, mods: string[], fittings: string[] = []) =>
  vehicleStats(cwn, rules.vehicles, { model: id, fittings, weapons: [], mods });

describe('vehicle mods (CWN 3.9.4, and the house tiers)', () => {
  it('lists the SRD’s mods and the house tiers', () => {
    const ids = modsOf(cwn, rules.vehicles).map((m) => m.id);
    expect(ids).toHaveLength(19);
    expect(ids).toContain('power-system-upgrade');
    expect(ids).toContain('engine-3');
  });

  it('adds what each mod says, by size', () => {
    const truck = stats('truck', [
      'augmented-armor',
      'extra-seating',
      'power-system-upgrade',
      'reinforced-chassis',
      'supplementary-tanks',
      'q-cladding',
    ]);
    expect(truck).toMatchObject({ armor: 9, crew: 6, power: 7, hp: 44, mass: 12, tankDays: 3 });
    expect(stats('car', ['ultralight-components', 'upgraded-speed'])).toMatchObject({
      hp: 24,
      mass: 8,
      speed: 1,
    });
    expect(stats('micro-flyer', ['reactive-defenses'])).toMatchObject({ armor: 0, ac: 15 });
    expect(stats('truck', [])).toMatchObject({ tankDays: 1 });
  });

  it('builds the chassis and engine tiers in order', () => {
    const tiers = ['chassis-1', 'chassis-2', 'chassis-3', 'engine-1', 'engine-2', 'engine-3'];
    expect(stats('truck', tiers)).toMatchObject({
      mass: 23,
      hp: 50,
      power: 9,
      speed: 1,
      problems: [],
    });
    expect(stats('truck', ['chassis-2', 'engine-3']).problems).toEqual([
      'Chassis II needs Chassis I',
      'Engine III needs Engine II',
    ]);
  });

  it('goes on once, but a Drone Hub twice on a Large vehicle; unknown mods are flagged', () => {
    expect(stats('truck', ['drone-hub', 'drone-hub']).problems).toEqual([]);
    expect(stats('car', ['drone-hub', 'drone-hub']).problems).toEqual([
      'Drone Hub is already on it',
    ]);
    expect(stats('truck', ['nope']).problems).toEqual(['unknown mod nope']);
  });

  it('counts Mass taken away against what the vehicle already carries', () => {
    const rig = vehicleStats(cwn, rules.vehicles, {
      ...rules.vehicles.rig,
      mods: ['reinforced-chassis'],
    });
    expect(rig.problems).toEqual(["14 Mass is more than the Truck's 12"]);
  });

  it('reads the house tiers’ rules from the effects', () => {
    const fx = modEffects(cwn, rules.vehicles, model('truck'), ['engine-1']);
    expect(fx).toMatchObject({ power: 2, mass: 0, problems: [] });
  });
});
