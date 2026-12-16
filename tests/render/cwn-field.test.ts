import { describe, expect, it } from 'vitest';
import {
  actorsOf,
  chipOf,
  detailOf,
  fieldSide,
  hpOf,
  nextActor,
  outOf,
  whoActs,
} from '../../src/render/cwn-field.ts';
import { FIELD_ART } from '../../src/render/field-art.ts';
import { battle, fighter, foe, weapon } from '../game/cwn/combat/helpers.ts';

// The fight on screen (Sam's ask, 2026-11-29): both sides by range band, riders in their vehicles.
const sizes = [
  { id: 'car', size: 'medium' },
  { id: 'motorcycle', size: 'small' },
];
const rig = fighter('rig', {
  name: 'The Rig',
  kind: 'vehicle',
  model: 'car',
  armor: 6,
  spareRounds: null,
});
const rook = fighter('rook', {
  name: 'Rook',
  aboard: 'rig',
  driving: true,
  soak: 3,
  mainUsed: true,
});
const vex = fighter('vex', { name: 'Vex', aboard: 'rig', cover: true });
const bike = foe('bike', {
  name: 'Motorcycle 1',
  kind: 'vehicle',
  model: 'motorcycle',
  band: 'far',
});
const odd = foe('odd', { name: 'Hauler', kind: 'vehicle', model: 'nope', band: 'far' });
const ganger = foe('ganger', {
  name: 'Ganger',
  aboard: 'bike',
  band: 'far',
  hp: -2,
  status: 'dead',
});
const dog = foe('dog', { name: 'Dog', kind: 'npc', band: 'melee', totalDefense: true });
const lost = foe('lost', { name: 'Stray', aboard: 'gone', kind: 'drone', maxHp: 0, hp: 0 });

describe('the field', () => {
  const b = battle([rig, rook, vex, bike, odd, ganger, dog, lost]);

  it('puts each side in its bands, with riders inside their vehicles', () => {
    const party = fieldSide(b, 'party', sizes);
    expect(party.far).toEqual([]);
    expect(party.close.map((u) => [u.chip.id, u.chip.art, u.riders.map((r) => r.id)])).toEqual([
      ['rig', 'car', ['rook', 'vex']],
    ]);
    const enemy = fieldSide(b, 'enemy', sizes);
    expect(enemy.far.map((u) => [u.chip.art, u.riders.length])).toEqual([
      ['bike', 1],
      ['car', 0],
    ]);
    expect(enemy.melee.map((u) => u.chip.art)).toEqual(['person']);
    // Riding in something no longer there: on the ground.
    expect(enemy.close.map((u) => [u.chip.id, u.chip.art, u.chip.health])).toEqual([
      ['lost', 'drone', 0],
    ]);
  });

  it('counts those out of the fight, riders too', () => {
    expect(outOf(fieldSide(b, 'enemy', sizes))).toBe(1);
    expect(outOf(fieldSide(b, 'party', sizes))).toBe(0);
  });

  it('reads hit points, status, and notes', () => {
    expect(chipOf(b, ganger, sizes)).toMatchObject({ hp: 0, out: true, status: 'dead' });
    expect(chipOf(b, rook, sizes).tags).toEqual(['driving', 'Soak 3', 'Heavy Pistol 8/8']);
    expect(chipOf(b, vex, sizes).tags).toContain('cover');
    expect(chipOf(b, dog, sizes).tags).toContain('defending');
    expect(chipOf(b, rig, sizes)).toMatchObject({ vehicle: true, health: 1 });
    expect(chipOf(b, rig, sizes).tags).toContain('Armor 6');
    const spirit = fighter('s', { kind: 'spirit', weapons: [weapon({ loaded: null })] });
    const machine = foe('m', { kind: 'machine' });
    expect([chipOf(b, spirit, sizes).art, chipOf(b, machine, sizes).art]).toEqual([
      'spirit',
      'machine',
    ]);
  });

  it('spells it all out in one line', () => {
    expect(detailOf(b, rook)).toBe(
      'Rook · close · HP 10/10 · Soak 3 · in The Rig, driving · Heavy Pistol 8/8 · 16 spare rounds',
    );
    expect(detailOf(b, vex)).toContain('in cover · in The Rig · ');
    expect(detailOf(b, rig)).toBe('The Rig · close · HP 10/10 · Armor 6 · Heavy Pistol 8/8');
    expect(detailOf(b, ganger)).toBe(
      'Ganger · far · HP 0/10 · in Motorcycle 1 · Heavy Pistol 8/8 · dead',
    );
  });
});

describe('who acts', () => {
  const jinx = () => fighter('jinx', { name: 'Jinx' });
  const down = () => fighter('down', { status: 'down' });

  it('lists the crew still up, with what they have left', () => {
    const b = battle([fighter('rook', { mainUsed: true }), down(), foe('f')]);
    expect(actorsOf(b)).toEqual([
      { id: 'rook', name: 'rook', main: false, move: true, ready: false },
    ]);
  });

  it('keeps the one picked, else the first with a Main action left', () => {
    const b = battle([fighter('rook', { mainUsed: true }), jinx()]);
    expect(whoActs(b, 'rook')).toBe('rook');
    expect(whoActs(b, null)).toBe('jinx');
    expect(whoActs(b, 'gone')).toBe('jinx');
    expect(whoActs(battle([fighter('rook', { mainUsed: true })]), null)).toBe('rook');
    expect(whoActs(battle([foe('f')]), null)).toBeNull();
  });

  it('moves on to the next with a Main action, round the crew', () => {
    const b = battle([
      fighter('a'),
      fighter('b', { mainUsed: true }),
      fighter('c', { mainUsed: true }),
    ]);
    expect(nextActor(b, 'b')).toBe('a');
    expect(nextActor(b, 'a')).toBeNull();
    expect(nextActor(battle([fighter('a'), fighter('b')]), 'a')).toBe('b');
  });

  it('counts a driver with a stunt left, though the wheel took their Main (2.4.8)', () => {
    const driver = (patch = {}) => fighter('d', { mainUsed: true, driving: true, ...patch });
    expect(whoActs(battle([driver(), fighter('g', { mainUsed: true })]), null)).toBe('d');
    expect(nextActor(battle([fighter('a'), driver()]), 'a')).toBe('d');
    expect(nextActor(battle([fighter('a'), driver({ stunt: true })]), 'a')).toBeNull();
  });
});

describe('the figures', () => {
  it('draws people, drones, machines, and spirits', () => {
    expect(new Set(Object.values(FIELD_ART)).size).toBe(Object.keys(FIELD_ART).length);
    const models = [
      fighter('crew', { kind: 'operator' }),
      fighter('air', { kind: 'drone', droneMove: { mode: 'fly', meters: 10 } }),
      fighter('land', { kind: 'drone', droneMove: { mode: 'ground', meters: 10 } }),
      fighter('water', { kind: 'drone', droneMove: { mode: 'swim', meters: 10 } }),
    ];
    const fight = battle(models);
    expect(models.map((model) => chipOf(fight, model, sizes).art)).toEqual([
      'crew',
      'drone',
      'crawler',
      'submersible',
    ]);
  });
});

describe('hit points by combatant', () => {
  it('keeps each one’s HP to compare after an action', () => {
    const b = battle([fighter('a', { hp: 4 }), foe('z', { hp: 3 })]);
    expect(hpOf(b)).toEqual({ a: 4, z: 3 });
  });
});
