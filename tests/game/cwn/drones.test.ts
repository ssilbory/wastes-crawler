import { describe, expect, it } from 'vitest';
import type { DroneChoice } from '../../../src/game/cwn/choices.ts';
import { evaluateCreationDrones } from '../../../src/game/cwn/creation-drones.ts';
import { droneStats, pilotNumbers, type PilotInput } from '../../../src/game/cwn/drones.ts';
import { evaluateOperator } from '../../../src/game/cwn/evaluate.ts';
import { createOperator } from '../../../src/game/cwn/finalize.ts';
import { migrateOperator } from '../../../src/game/cwn/roster.ts';
import { operatorSheet } from '../../../src/game/cwn/sheet.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';
import { cwn, rules, soldier } from './fixture.ts';

const stats = (model: string, fittings: string[] = [], weapons: string[] = []) =>
  droneStats(cwn, rules.drones, { model, fittings, weapons });

describe('droneStats (CWN 3.8.1, 3.8.3)', () => {
  it('reads a bare drone', () => {
    expect(stats('pitbull')).toMatchObject({
      name: 'Pitbull',
      ac: 15,
      hp: 15,
      encumbrance: 5,
      hardpoints: 1,
      hardpointSize: 'rifle',
      batteryHours: 1,
      cost: 5000,
      problems: [],
    });
  });

  it('applies fittings and prices them off the base cost', () => {
    const s = stats('roach', ['improved-armor', 'enhanced-structure', 'extended-range']);
    expect(s).toMatchObject({
      ac: 15,
      hp: 10,
      encumbrance: 4,
      batteryHours: 2,
      fittingsUsed: 3,
      cost: 1750,
      extrasCost: 750,
    });
    expect(stats('kerberos', ['improved-armor', 'enhanced-structure']).ac).toBe(18);
    expect(stats('kerberos', ['improved-armor', 'enhanced-structure']).hp).toBe(25);
    expect(stats('javelin', ['improved-armor']).ac).toBe(18);
  });

  it('enforces fitting slots, repeats, modes, and sizes', () => {
    expect(stats('mouse', ['sleep-mode']).problems).toEqual([
      "1 fittings is more than the Mouse's 0",
    ]);
    expect(stats('roach', ['sleep-mode', 'sleep-mode']).problems).toEqual([
      "Sleep Mode can't go on this drone again",
    ]);
    expect(stats('roach', ['memory-banks', 'memory-banks', 'memory-banks']).problems).toEqual([]);
    expect(stats('roach', ['ammo-caddy', 'ammo-caddy', 'ammo-caddy']).problems).toContain(
      "Ammo Caddy can't go on this drone again",
    );
    expect(stats('kerberos', ['ammo-caddy', 'ammo-caddy', 'ammo-caddy']).problems).toEqual([]);
    expect(stats('roach', ['altitude-boost-unit']).problems).toEqual([
      "Altitude Boost Unit doesn't fit a ground drone",
    ]);
    expect(stats('pitbull', ['wallcrawler']).problems).toEqual([
      'Wallcrawler needs a drone of Encumbrance 3 or less',
    ]);
    expect(stats('kerberos', ['stealth-package']).problems).toHaveLength(1);
    expect(stats('hummingbird', ['glider-grips']).problems).toEqual([]);
    expect(stats('roach', ['emergency-evac-litter']).problems).toEqual([]);
    expect(stats('pitbull', ['nope']).problems).toEqual(['unknown fitting nope']);
  });

  it('notes a needed minimum Encumbrance', () => {
    // No portable flying drone is under Encumbrance 3, so check the rule on a custom one.
    const tiny = {
      ...cwn,
      drones: [{ ...(cwn.drones[2] as (typeof cwn.drones)[number]), id: 'gnat', encumbrance: 1 }],
    };
    expect(
      droneStats(tiny, rules.drones, { model: 'gnat', fittings: ['glider-grips'], weapons: [] })
        .problems,
    ).toEqual(['Glider Grips needs a drone of Encumbrance 3 or more']);
  });

  it('adds a hardpoint with Weapon Hardpoint, counting it as two fittings, and mounts guns by size', () => {
    const s = stats('roach', ['weapon-hardpoint'], ['light-pistol']);
    expect(s).toMatchObject({
      hardpoints: 1,
      fittingsUsed: 2,
      cost: 1000 + 250 + 200,
      problems: [],
    });
    expect(stats('roach', ['weapon-hardpoint'], ['rifle']).problems).toEqual([
      'the Roach only mounts pistol-sized guns',
    ]);
    expect(stats('pitbull', [], ['rifle', 'rifle']).problems).toEqual([
      'the Pitbull has 1 hardpoints',
    ]);
    expect(stats('pitbull', [], ['knife']).problems).toEqual(["Knife can't be mounted on a drone"]);
    expect(stats('pitbull', [], ['grnd-launcher']).problems).toEqual([
      'the Pitbull only mounts rifle-sized guns',
    ]);
    expect(stats('kerberos', [], ['hvy-machine-gun']).problems).toEqual([]);
    expect(stats('pitbull', [], ['combat-rifle']).restricted).toBe(true);
    expect(stats('pitbull', [], ['nope']).problems).toEqual(["nope can't be mounted on a drone"]);
  });

  it('reports an unknown model', () => {
    expect(stats('nope')).toMatchObject({ problems: ['unknown drone nope'], cost: 0 });
  });
});

describe('pilotNumbers (CWN 3.8.4)', () => {
  const pilot: PilotInput = {
    attackBonus: 0,
    skills: { drive: 1 },
    intDexModifier: 1,
    remoteControl: false,
    cranialJack: false,
  };

  it('flies with Drive, on a control board unless there’s a Remote Control Unit', () => {
    expect(pilotNumbers(stats('pitbull'), pilot)).toEqual({
      canPilot: true,
      pilotedAttack: 0,
      autonomousAttack: null,
    });
    expect(pilotNumbers(stats('pitbull'), { ...pilot, remoteControl: true }).pilotedAttack).toBe(2);
    const kill = stats('pitbull', ['command-deck-kill', 'improved-targeting-logic']);
    expect(pilotNumbers(kill, pilot).autonomousAttack).toBe(3);
    expect(pilotNumbers(kill, { ...pilot, skills: {} })).toEqual({
      canPilot: false,
      pilotedAttack: null,
      autonomousAttack: null,
    });
  });
});

describe('drones at creation (CWN 1.7.5, 1.6.2)', () => {
  const drone = (patch: Partial<DroneChoice>): DroneChoice => ({
    model: 'mouse',
    fittings: [],
    weapons: [],
    paidBy: 'cash',
    ...patch,
  });
  const pilot = [{ id: 'drone-pilot', level: 1 as const }];
  const creation = (drones: DroneChoice[], foci = pilot) =>
    evaluateCreationDrones(cwn, rules.drones, drones, foci);

  it('pays from the $500, the free item, or the Drone Pilot budget', () => {
    expect(creation([drone({})])).toMatchObject({
      status: { state: 'ok' },
      cash: 500,
      free: false,
      budget: 1000,
    });
    expect(
      creation([drone({ model: 'roach', paidBy: 'free', fittings: ['sleep-mode'] })]),
    ).toMatchObject({ cash: 100, free: true });
    expect(creation([drone({ model: 'roach', paidBy: 'budget' })])).toMatchObject({
      status: { state: 'ok' },
      budgetSpent: 1000,
    });
  });

  it('refuses what the rules don’t allow', () => {
    expect(creation([drone({ model: 'roach', paidBy: 'budget' })], []).status).toMatchObject({
      message: 'only a Drone Pilot has a drone budget',
    });
    expect(creation([drone({ model: 'hummingbird', paidBy: 'budget' })]).status).toMatchObject({
      message: "that's $2000 of a $1000 drone budget",
    });
    expect(creation([drone({ model: 'hummingbird', paidBy: 'free' })]).status).toMatchObject({
      message: 'the free item can cost at most $1000',
    });
    expect(creation([drone({ paidBy: 'free' }), drone({ paidBy: 'free' })]).status).toMatchObject({
      message: 'only one drone can be the free item',
    });
    expect(creation([drone({ model: 'pitbull', weapons: ['combat-rifle'] })]).status).toMatchObject(
      { message: 'Pitbull: a mounted gun needs a Contact to buy' },
    );
    expect(creation([drone({ fittings: ['sleep-mode'] })]).status).toMatchObject({
      message: "Mouse: 1 fittings is more than the Mouse's 0",
    });
  });

  it('shares the $500 and the free item with the gear step', () => {
    const e = (drones: DroneChoice[], freeItem = soldier().gear.freeItem) =>
      evaluateOperator(cwn, rules, soldier({ drones, gear: { ...soldier().gear, freeItem } }));
    expect(e([drone({})]).steps.gear).toMatchObject({ state: 'error' });
    expect(e([drone({ paidBy: 'free' })]).steps.gear).toMatchObject({
      message: 'the one free item is already a drone',
    });
    expect(e([drone({ paidBy: 'free' })], null).steps.gear.state).toBe('ok');
  });

  it('saves the drones, and shows them on the sheet', () => {
    const choices = soldier({
      drones: [drone({ model: 'roach', paidBy: 'free', fittings: ['sleep-mode'] })],
      gear: { ...soldier().gear, freeItem: null },
    });
    const made = createOperator(cwn, rules, choices, 'r', scriptedRng([3]));
    if (!('operator' in made)) throw new Error(made.error);
    expect(made.operator.drones).toEqual([
      { model: 'roach', fittings: ['sleep-mode'], weapons: [], hp: 8, focusGear: false },
    ]);
    expect(made.operator.cash).toBe(500 - 250 - 40 - 100);
    const sheet = operatorSheet(cwn, rules, made.operator);
    expect(sheet.drones[0]).toMatchObject({
      hp: 8,
      focusGear: false,
      canPilot: true,
      pilotedAttack: -1,
      stats: { name: 'Roach' },
    });
  });
});

describe('migrateOperator to version 3', () => {
  it('gives earlier operators no drones', () => {
    expect(migrateOperator({ version: 2, id: 'a' })).toEqual({
      version: 10,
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
      skillPoints: 0,
      skillCredit: {},
      boosts: 0,
      pendingFoci: 0,
      pendingEdges: 0,
      id: 'a',
      drones: [],
      vehicles: [],
    });
    expect(migrateOperator({ version: 1, id: 'a' })).toEqual({
      id: 'a',
      cyber: [],
      syndromes: [],
      alienation: 0,
      drones: [],
      vehicles: [],
      version: 10,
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
      skillPoints: 0,
      skillCredit: {},
      boosts: 0,
      pendingFoci: 0,
      pendingEdges: 0,
    });
  });
});
