import { describe, expect, it } from 'vitest';
import type { VehicleChoice } from '../../../src/game/cwn/choices.ts';
import { evaluateCreationVehicles } from '../../../src/game/cwn/creation-vehicles.ts';
import { evaluateOperator } from '../../../src/game/cwn/evaluate.ts';
import { createOperator } from '../../../src/game/cwn/finalize.ts';
import { migrateOperator } from '../../../src/game/cwn/roster.ts';
import { operatorSheet } from '../../../src/game/cwn/sheet.ts';
import { vehicleStats } from '../../../src/game/cwn/vehicles.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';
import { cwn, rules, soldier } from './fixture.ts';

const stats = (model: string, fittings: string[] = [], weapons: string[] = []) =>
  vehicleStats(cwn, rules.vehicles, { model, fittings, weapons });

describe('vehicleStats (CWN 3.9.0 to 3.9.3)', () => {
  it('reads a bare vehicle', () => {
    expect(stats('car')).toMatchObject({
      name: 'Car',
      size: 'medium',
      armor: 6,
      hp: 30,
      crew: 5,
      power: 3,
      mass: 7,
      hardpoints: 1,
      cost: 5000,
      restricted: false,
      problems: [],
    });
  });

  it('builds the rig: a Truck with quarters, tools, offroad gear, seats, a Ram Plate, and a mounted Rifle', () => {
    const rig = vehicleStats(cwn, rules.vehicles, rules.vehicles.rig);
    // Extra Passengers and factory Extra Seating each seat 4 more on a Large vehicle (3.9.2, 3.9.4).
    expect(rig).toMatchObject({
      crew: 10,
      powerUsed: 1,
      power: 3,
      massUsed: 14,
      ramPlate: true,
      mass: 14,
      services: ['living-quarters', 'tool-rack'],
      problems: [],
    });
  });

  it('applies fittings: plating, durability, power systems, and hardpoints', () => {
    expect(stats('car', ['armor-plating']).armor).toBe(9);
    // One on any vehicle, a house limit (the SRD allows Medium ones two and Large ones three).
    for (const [model, name] of [
      ['motorcycle', 'Motorcycle'],
      ['car', 'Car'],
      ['truck', 'Truck'],
    ] as const) {
      expect(stats(model, ['armor-plating']).problems).toEqual([]);
      expect(stats(model, ['armor-plating', 'armor-plating']).problems).toContain(
        `Armor Plating can't go on this ${name} again`,
      );
    }
    expect(stats('truck', ['extra-durability']).hp).toBe(44);
    expect(stats('truck', ['power-system-large'])).toMatchObject({ power: 11, massUsed: 5 });
    expect(stats('truck', ['hardpoint-support']).hardpoints).toBe(2);
    expect(stats('car', ['cargo-space', 'cargo-space', 'smugglers-hold']).problems).toEqual([]);
    expect(stats('car', ['medbay']).services).toEqual(['medbay']);
  });

  it('enforces sizes, Power, and Mass', () => {
    expect(stats('motorcycle', ['tool-rack']).problems).toEqual([
      'Tool Rack needs a bigger vehicle than a Motorcycle',
    ]);
    expect(stats('car', ['limpet-mount-medium']).problems).toContain(
      'Limpet Mount (Medium) needs a bigger vehicle than a Car',
    );
    expect(stats('truck', ['field-portable']).problems).toEqual([
      'Field Portable needs a smaller vehicle than a Truck',
    ]);
    expect(stats('motorcycle', ['ecm-emitter']).problems).toContain(
      'ECM Emitter needs a bigger vehicle than a Motorcycle',
    );
    expect(stats('motorcycle', ['jack-control-port']).problems).toEqual([
      "2 Power is more than the Motorcycle's 1",
    ]);
    expect(
      stats('car', ['extra-durability', 'tool-rack', 'cargo-space', 'cargo-space']).problems,
    ).toEqual(["8 Mass is more than the Car's 7"]);
    expect(stats('car', ['nope']).problems).toEqual(['unknown fitting nope']);
  });

  it('mounts guns by size, for Power and Mass', () => {
    expect(stats('car', [], ['shotgun'])).toMatchObject({ massUsed: 1, cost: 5200, problems: [] });
    expect(stats('car', [], ['light-pistol']).problems).toEqual([
      "Light Pistol can't be mounted on a vehicle",
    ]);
    expect(stats('car', [], ['knife', 'rifle']).problems).toContain('the Car has 1 hardpoint');
    expect(stats('car', [], ['mounted-autogun']).problems).toContain(
      'Mounted Autogun needs a bigger vehicle than a Car',
    );
    expect(stats('truck', [], ['mounted-autogun'])).toMatchObject({
      powerUsed: 2,
      massUsed: 3,
      restricted: true,
    });
    expect(stats('truck', [], ['main-tank-gun']).problems).toContain(
      "Main Tank Gun can't go on a Truck",
    );
    expect(stats('tank', [], ['main-tank-gun']).problems).toEqual([]);
    expect(stats('car', [], ['anti-materiel-rifle'])).toMatchObject({ powerUsed: 1, massUsed: 2 });
    expect(stats('car', [], ['nope']).problems).toEqual(["nope can't be mounted on a vehicle"]);
  });

  it('reports an unknown model', () => {
    expect(stats('nope')).toMatchObject({
      problems: ['unknown vehicle nope'],
      cost: 0,
      size: null,
    });
  });
});

describe('vehicles at creation (CWN 1.7.5, 1.6.2)', () => {
  const vehicle = (patch: Partial<VehicleChoice>): VehicleChoice => ({
    model: 'motorcycle',
    fittings: [],
    weapons: [],
    paidBy: 'free',
    ...patch,
  });
  const ace = [{ id: 'ace-driver', level: 1 as const }];
  const creation = (vs: VehicleChoice[], foci = ace, droneFree = false) =>
    evaluateCreationVehicles(cwn, rules.vehicles, vs, foci, droneFree);

  it('pays from the $500, the free item, or the vehicle budget', () => {
    expect(creation([vehicle({})])).toMatchObject({
      status: { state: 'ok' },
      free: true,
      cash: 0,
      budget: 5000,
    });
    expect(creation([vehicle({ model: 'car', paidBy: 'budget' })])).toMatchObject({
      status: { state: 'ok' },
      budgetSpent: 5000,
    });
    expect(creation([vehicle({ paidBy: 'cash' })])).toMatchObject({ cash: 1000, free: false });
    expect(creation([vehicle({ fittings: ['smugglers-hold'] })]).cash).toBe(1000);
  });

  it('refuses what the rules don’t allow', () => {
    expect(creation([vehicle({ model: 'car', paidBy: 'budget' })], []).status).toMatchObject({
      message: 'only an Ace Driver or Roamer has a vehicle budget',
    });
    expect(creation([vehicle({ model: 'truck', paidBy: 'budget' })]).status).toMatchObject({
      message: "that's $7500 of a $5000 vehicle budget",
    });
    expect(creation([vehicle({ model: 'car' })]).status).toMatchObject({
      message: 'the free item can cost at most $1000',
    });
    expect(creation([vehicle({})], ace, true).status).toMatchObject({
      message: 'only one drone or vehicle can be the free item',
    });
    expect(creation([vehicle({ model: 'apc', paidBy: 'budget' })]).status).toMatchObject({
      message: 'APC: it or a mounted gun needs a Contact to buy',
    });
    expect(creation([vehicle({ fittings: ['tool-rack'] })]).status).toMatchObject({
      message: 'Motorcycle: Tool Rack needs a bigger vehicle than a Motorcycle',
    });
  });

  it('saves the vehicles, shares the free item, and shows them on the sheet', () => {
    const choices = soldier({
      vehicles: [vehicle({})],
      gear: { ...soldier().gear, freeItem: null },
    });
    expect(evaluateOperator(cwn, rules, choices).steps.gear.state).toBe('ok');
    const made = createOperator(cwn, rules, choices, 'r', scriptedRng([3]));
    if (!('operator' in made)) throw new Error(made.error);
    expect(made.operator.vehicles).toEqual([
      { model: 'motorcycle', fittings: [], weapons: [], hp: 10, focusGear: false },
    ]);
    expect(operatorSheet(cwn, rules, made.operator).vehicles[0]).toMatchObject({
      hp: 10,
      stats: { name: 'Motorcycle', speed: 1 },
    });
  });
});

describe('migrateOperator to version 4', () => {
  it('gives earlier operators no vehicles', () => {
    expect(migrateOperator({ version: 3, id: 'a' })).toEqual({
      version: 11,
      magic: false,
      spells: [],
      prepared: [],
      designs: [],
      arts: [],
      artSkill: null,
      darkArts: [],
      deck: null,
      programs: [],
      loaded: [],
      id: 'a',
      vehicles: [],
      skillPoints: 0,
      skillCredit: {},
      boosts: 0,
      pendingFoci: 0,
      pendingEdges: 0,
    });
  });
});
