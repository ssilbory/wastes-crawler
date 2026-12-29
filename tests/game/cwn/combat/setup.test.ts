import { describe, expect, it } from 'vitest';
import { skirmishBattle } from '../../../../src/game/cwn/combat/skirmish.ts';
import {
  machineCombatant,
  npcCombatant,
  npcWeaponRecord,
} from '../../../../src/game/cwn/combat/foes.ts';
import { loadWastes } from '../../../../src/data/cwn.ts';
import {
  droneCombatant,
  operatorCombatant,
  operatorWeapons,
} from '../../../../src/game/cwn/combat/setup.ts';
import { createOperator } from '../../../../src/game/cwn/finalize.ts';
import { droneSheet } from '../../../../src/game/cwn/sheet.ts';
import type { Operator } from '../../../../src/data/schemas/cwn/index.ts';
import { droneStats } from '../../../../src/game/cwn/drones.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { cwn, rules, soldier } from '../fixture.ts';
import { fighter, nth } from './helpers.ts';

const made = createOperator(cwn, rules, soldier(), 'rook', scriptedRng([4]));
if (!('operator' in made)) throw new Error('fixture');
const rook: Operator = made.operator;
const npc = (id: string) =>
  nth(
    cwn.npcs.filter((n) => n.id === id),
    0,
  );
const mods = { str: 1, dex: 0, con: 0, int: 0, wis: 0, cha: -1 };

describe('operator weapons (CWN 2.4.5, 2.4.6)', () => {
  it('folds in attack bonus, attribute, and skill, untrained at -2', () => {
    const ws = operatorWeapons(cwn, rules.mods, rook, 1, mods);
    expect(ws.map((w) => w.id)).toEqual(['rifle', 'knife', 'unarmed-attack']);
    // Rifle: AB 1, Dex 0, Shoot-0. Knife: Str 1, Stab-0. Unarmed: no Punch, -2.
    expect(ws[0]).toMatchObject({ hit: 1, melee: false, twoHanded: true, range: { normal: 200 } });
    expect(ws[1]).toMatchObject({
      hit: 2,
      melee: true,
      damageBonus: 1,
      shockBonus: 1,
      range: null,
    });
    expect(ws[2]).toMatchObject({ hit: 0, damageBonus: 1 });
  });

  it('adds Punch, Killing Blow, Armsmaster, and Deadeye', () => {
    const o: Operator = {
      ...rook,
      level: 3,
      edges: ['killing-blow', 'on-target'],
      foci: [
        { id: 'armsmaster', level: 1 },
        { id: 'deadeye', level: 1 },
      ],
      skills: { ...rook.skills, stab: 1, shoot: 1, punch: 1 },
      inventory: [
        ...rook.inventory,
        { kind: 'weapon', id: 'grenade-frag', quantity: 2 },
        { kind: 'weapon', id: 'light-pistol', quantity: 1 },
      ],
    };
    const untrained = operatorWeapons(
      cwn,
      rules.mods,
      {
        ...o,
        skills: {},
        inventory: [...o.inventory, { kind: 'weapon', id: 'demo-charge', quantity: 1 }],
      },
      0,
      mods,
    );
    expect(untrained.find((w) => w.id === 'demo-charge')).toMatchObject({
      hit: -2,
      damageBonus: 2,
    });
    expect(untrained.find((w) => w.id === 'knife')).toMatchObject({ damageBonus: 1 + 2 });
    const ws = operatorWeapons(cwn, rules.mods, o, 3, mods);
    expect(ws.map((w) => w.id)).toEqual(['light-pistol', 'rifle', 'knife', 'unarmed-attack']);
    expect(ws[0]).toMatchObject({ damageBonus: 0 + 2 + 1, traumaBonus: 1, twoHanded: false });
    expect(ws[2]).toMatchObject({ damageBonus: 1 + 2 + 1, shockBonus: 1 + 2 + 1 });
    expect(ws[3]).toMatchObject({ damageBonus: 1 + 1 + 2 });
  });
});

describe('combatants', () => {
  it('builds an operator from their sheet', () => {
    const c = operatorCombatant(
      cwn,
      rules,
      {
        ...rook,
        foci: [
          { id: 'close-combatant', level: 1 },
          { id: 'alert', level: 1 },
        ],
        inventory: [
          ...rook.inventory,
          { kind: 'gear', id: 'ammunition-per-round', quantity: 30 },
          { kind: 'gear', id: 'kit-medkit', quantity: 1 },
        ],
      },
      'far',
    );
    expect(c).toMatchObject({
      side: 'party',
      kind: 'operator',
      band: 'far',
      soak: 3,
      rangedAc: 13,
      traumaTarget: 7,
      spareRounds: 30,
      hasMedkit: true,
      ignoresMeleeShock: true,
      pistolsInMelee: true,
      alert: true,
      dexModifier: 0,
    });
    expect(operatorCombatant(cwn, rules, rook, 'close')).toMatchObject({
      spareRounds: 0,
      hasMedkit: false,
    });
  });

  it('builds drones: led by the pilot or their own logic, or not at all', () => {
    const pilot = fighter('p', { band: 'far' });
    const stats = droneStats(cwn, rules.drones, {
      model: 'pitbull',
      fittings: [],
      weapons: ['rifle'],
    });
    const sheet = {
      ...droneSheet(stats, {
        attackBonus: 0,
        skills: { drive: 1 },
        intDexModifier: 1,
        remoteControl: true,
        cranialJack: false,
      }),
      hp: 15,
    };
    const d = droneCombatant(cwn, sheet, ['rifle', 'knife', 'nope'], pilot, 0);
    expect(d).toMatchObject({
      id: 'p-drone-0',
      band: 'far',
      pilot: 'p',
      autonomous: false,
      hp: 15,
      rangedAc: 15,
    });
    expect(d?.weapons.map((w) => [w.id, w.hit])).toEqual([['rifle', 2]]);
    const both = droneCombatant(cwn, sheet, ['rifle', 'light-pistol'], pilot, 1);
    expect(both?.weapons.map((w) => w.hit)).toEqual([2, 2]);
    expect(
      droneCombatant(cwn, { ...sheet, canPilot: false, pilotedAttack: null }, [], pilot, 0),
    ).toBeNull();
    const auto = droneCombatant(
      cwn,
      { ...sheet, canPilot: false, pilotedAttack: null, autonomousAttack: 4 },
      ['rifle'],
      pilot,
      0,
    );
    expect(auto).toMatchObject({ autonomous: true, weapons: [{ hit: 4 }] });
  });

  it('reads an SRD stat block’s weapons', () => {
    expect(npcWeaponRecord(cwn, 'Modded Heavy Pistol')?.id).toBe('heavy-pistol');
    const c = npcCombatant(cwn, npc('breaching-team-member'), 2, 'close');
    expect(c).toMatchObject({
      id: 'breaching-team-member-2',
      name: 'Breaching Team Member 3',
      soak: 15,
      morale: 9,
      spareRounds: null,
    });
    expect(c.weapons.map((w) => [w.name, w.melee, w.hit])).toEqual([['Combat Shotgun', false, 5]]);
    const dog = npcCombatant(cwn, npc('vicious-guard-dog'), 0, 'melee');
    expect(dog.weapons[0]).toMatchObject({ name: 'Bite', melee: true, hit: 3, shock: null });
    const cop = npcCombatant(cwn, npc('low-end-private-security-and-street-muscle'), 0, 'close');
    expect(cop.weapons[1]).toMatchObject({
      name: 'Club',
      melee: true,
      shock: { damage: 1, maxAc: 18 },
    });
    const beast = npcCombatant(cwn, npc('cybered-attack-beast'), 0, 'close');
    expect(beast).toMatchObject({
      attacksPerAction: 2,
      weapons: [{ melee: true, shock: { damage: 4, maxAc: null } }],
    });
    const pistol = {
      name: 'Heavy Pistol',
      damage: { count: 1, sides: 8, modifier: 0 },
      trauma: null,
      shock: null,
      magazine: 8,
      burst: false,
      nonLethal: false,
    };
    expect(
      npcCombatant(cwn, { ...npc('vicious-guard-dog'), weapons: [pistol] }, 0, 'close').weapons[0],
    ).toMatchObject({
      melee: false,
      hit: 3,
      range: { normal: 10, max: 100 },
    });
  });
});

describe('rogue machines', () => {
  it('fight as their drone’s stat line and guns, on their own, without Morale never breaking', () => {
    const wastes = loadWastes();
    const kerberos = nth(
      wastes.machines.filter((m) => m.id === 'kerberos-sentinel'),
      0,
    );
    const c = machineCombatant(cwn, rules.drones, kerberos, 0, 'far');
    expect(c).toMatchObject({
      kind: 'machine',
      side: 'enemy',
      autonomous: true,
      morale: null,
      hp: 25,
      rangedAc: 18,
      traumaTarget: 8,
      band: 'far',
    });
    expect(c.weapons.map((w) => [w.id, w.hit])).toEqual([
      ['combat-rifle', 3],
      ['combat-rifle', 3],
      ['shotgun', 3],
    ]);
    const roach = machineCombatant(cwn, rules.drones, nth(wastes.machines, 0), 1, 'close');
    expect(roach).toMatchObject({ name: 'Feral Roach 2', weapons: [{ id: 'bite', hit: 2 }] });
  });
});

describe('skirmishBattle', () => {
  it('lines up operators at full health, their drones, and the foes', () => {
    const withDrone: Operator = {
      ...rook,
      hp: 1,
      drones: [{ model: 'roach', fittings: [], weapons: [], hp: 8, focusGear: false }],
    };
    const unflown: Operator = {
      ...rook,
      id: 'k',
      skills: {},
      drones: [{ model: 'roach', fittings: [], weapons: [], hp: 8, focusGear: false }],
    };
    const b = skirmishBattle(
      cwn,
      rules,
      [withDrone, unflown],
      [
        { npc: 'gang-member', count: 2 },
        { npc: 'vicious-guard-dog', count: 1 },
      ],
      'far',
      { ...scriptedRng([5, 3, 3]), state: () => [1, 2, 3, 4] },
    );
    expect(b.combatants.map((c) => c.id)).toEqual([
      'rook',
      'rook-drone-0',
      'k',
      'gang-member-0',
      'gang-member-1',
      'vicious-guard-dog-2',
    ]);
    expect(b.combatants[0]).toMatchObject({ hp: 6, band: 'far' });
  });
});
