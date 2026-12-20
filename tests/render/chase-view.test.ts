import { describe, expect, it } from 'vitest';
import type { WastesContent, WastesEncounter } from '../../src/data/schemas/cwn/index.ts';
import { leaveRig } from '../../src/game/cwn/wastes/leave.ts';
import { newWastesWorld, type WastesContext } from '../../src/game/cwn/wastes/world.ts';
import { CHASE_ART, chaseArt } from '../../src/render/chase-art.ts';
import {
  chaseScene,
  chaseStrip,
  partyArt,
  roadScene,
  type ChaseScene,
} from '../../src/render/chase-view.ts';
import { createRng } from '../../src/rules/rng.ts';
import { nth } from '../game/cwn/combat/helpers.ts';
import { ctx as shipped, kept, operator, tiny, tinyCtx } from '../game/cwn/wastes/helpers.ts';

// The chase screen's road strip (Sam's call, phase 9d; vendor/cwn-srd/ 2.6.2 Vehicle Chases).
const bikers: WastesEncounter = {
  kind: 'npc',
  id: 'gang-member',
  count: 2,
  ride: { model: 'motorcycle', fittings: [], weapons: [], crew: 1 },
  weight: 1,
  bullets: null,
  scrap: null,
  fuel: null,
};
const map = nth(tiny.maps, 0);
const content: WastesContent = {
  ...tiny,
  maps: [{ ...map, encounters: [...map.encounters, bikers] }, nth(tiny.maps, 1)],
};
const ctx: WastesContext = { ...tinyCtx, content };
const RIDE = map.encounters.length;
const FOOT = 0;

const world = (entry: number, hostile = true) => {
  const w = newWastesWorld(ctx, [operator('a')], createRng('c'));
  w.encounter = { entry, count: 3, hostile, scouted: false, caught: false };
  return w;
};

const bike = { vehicle: 'Motorcycle', art: 'bike' } as const;
const scene: ChaseScene = {
  rig: { name: 'The Rig', art: 'truck' },
  convoy: [],
  pursuers: [bike, bike, bike],
  band: 'close',
  caught: false,
};

describe('the chase scene', () => {
  it('is the rig against a hostile line in vehicles', () => {
    const w = world(RIDE);
    expect(chaseScene(ctx, w)).toEqual(scene);
    w.encounter = { entry: RIDE, count: 1, hostile: true, scouted: true, caught: true };
    expect(chaseScene(ctx, w)).toMatchObject({ pursuers: [bike], band: 'far', caught: true });
  });

  it('fields a camp driven into as its one vehicle (Vehicle raids)', () => {
    const w = newWastesWorld(shipped, [operator('a')], createRng('c'));
    const raid = 'chrome-jackals-camp';
    w.encounter = { entry: 0, count: 6, hostile: true, scouted: false, caught: true, raid };
    expect(chaseScene(shipped, w)).toMatchObject({ pursuers: [bike], band: 'close', caught: true });
  });

  it('is nothing without a hostile encounter in vehicles', () => {
    const w = world(RIDE, false);
    expect(chaseScene(ctx, w)).toBeNull();
    expect(chaseScene(ctx, world(FOOT))).toBeNull();
    w.encounter = null;
    expect(chaseScene(ctx, w)).toBeNull();
  });

  it('is nothing for a party on foot, its rig parked', () => {
    const w = world(RIDE);
    const { encounter } = w;
    w.encounter = null;
    expect(leaveRig(ctx, w, { stay: [] })).toBeNull();
    w.encounter = encounter;
    expect(chaseScene(ctx, w)).toBeNull();
  });
});

describe('the chase scene with kept vehicles', () => {
  const car = { model: 'car', hp: 30, fuel: 5, fault: false };

  it('puts the driven ones in beside the rig', () => {
    const w = world(RIDE);
    w.crew.push(operator('b'));
    w.fleet = [{ ...kept(car), driver: 'b' }, kept(car, 'vehicle-2')];
    const art = { name: 'Car', art: 'car' };
    expect(chaseScene(ctx, w)).toMatchObject({ convoy: [art] });
    const strip = chaseStrip(chaseScene(ctx, w) as ChaseScene, null);
    expect(strip.cars.slice(0, 2).map((c) => [c.key, c.label, c.state])).toEqual([
      ['rig', 'The Rig', 'rig'],
      ['convoy-0', art.name, 'rig'],
    ]);
  });

  it('leads with the party’s car when it is out in one', () => {
    const w = world(RIDE);
    const { encounter } = w;
    w.encounter = null;
    w.fleet = [kept(car)];
    expect(leaveRig(ctx, w, { stay: [], vehicle: 'vehicle-1' })).toBeNull();
    w.encounter = encounter;
    expect(chaseScene(ctx, w)).toMatchObject({ rig: { name: 'Car', art: 'car' }, convoy: [] });
    expect([partyArt(ctx, w), partyArt(ctx, world(RIDE))]).toEqual(['car', 'truck']);
    (w.fleet[0] as { hp: number }).hp = 0;
    expect(chaseScene(ctx, w)).toBeNull();
  });
});

describe('the road strip', () => {
  it('puts the pursuers behind the rig by band, each a little further back', () => {
    const strip = chaseStrip(scene, null);
    const [rig, ...foes] = strip.cars;
    expect(rig).toMatchObject({ key: 'rig', label: 'The Rig', state: 'rig', roll: null });
    expect(foes.map((c) => [c.label, c.state, c.x, c.y])).toEqual([
      ['Motorcycle 1', 'chasing', 430, 192],
      ['Motorcycle 2', 'chasing', 370, 126],
      ['Motorcycle 3', 'chasing', 310, 192],
    ]);
    expect(strip.lines).toEqual(['They are at close range.']);
    const far = chaseStrip({ ...scene, band: 'far' }, null);
    expect(nth(far.cars, 1).x).toBe(280);
    expect(far.lines).toEqual(['They are at far range.']);
  });

  it('shows foes who already have the rig alongside it, with nothing to add', () => {
    const strip = chaseStrip({ ...scene, caught: true }, null);
    expect(strip.cars.slice(1).map((c) => c.state)).toEqual(['caught', 'caught', 'caught']);
    expect(nth(strip.cars, 1).x).toBe(540);
    expect(strip.lines).toEqual([]);
  });

  it('moves each pursuer by its roll against the pace: equal catches up', () => {
    const strip = chaseStrip(scene, { driver: 'Rook', pace: 9, rolls: [8, 9, 12] });
    expect(strip.cars.slice(1).map((c) => [c.state, c.roll, c.x])).toEqual([
      ['lost', 8, 170],
      ['caught', 9, 480],
      ['caught', 12, 420],
    ]);
    expect(strip.lines).toEqual([
      'Rook floors it: a pace of 9.',
      'Motorcycle 1 rolls 8: lost.',
      'Motorcycle 2 rolls 9: caught up.',
      'Motorcycle 3 rolls 12: caught up.',
    ]);
  });

  it('numbers each kind of vehicle on its own', () => {
    const car = { vehicle: 'Car', art: 'car' } as const;
    const strip = chaseStrip({ ...scene, pursuers: [bike, car, bike] }, null);
    expect(strip.cars.map((c) => c.label)).toEqual([
      'The Rig',
      'Motorcycle 1',
      'Car 1',
      'Motorcycle 2',
    ]);
  });

  it('lays out a road skirmish: the crew’s own rig against every group', () => {
    const groups = [
      { ride: { model: 'motorcycle' }, count: 2 },
      { ride: { model: 'truck' }, count: 1 },
    ];
    const design = { model: 'car', fittings: [], weapons: [] };
    expect(roadScene(ctx, design, groups, 'far')).toEqual({
      rig: { name: 'The Rig', art: 'car' },
      convoy: [],
      pursuers: [bike, bike, { vehicle: 'Truck', art: 'truck' }],
      band: 'far',
      caught: false,
    });
  });

  it('keeps the lost in sight at the left edge', () => {
    const rolls = [1, 1, 1, 1, 1, 1];
    const strip = chaseStrip(
      { ...scene, pursuers: rolls.map(() => bike) },
      { driver: 'Rook', pace: 20, rolls },
    );
    expect(strip.cars.slice(1).map((c) => c.x)).toEqual([170, 110, 50, 50, 50, 50]);
  });
});

describe('the silhouettes', () => {
  it('picks one by the vehicle, else by its size', () => {
    expect(chaseArt({ id: 'motorcycle', size: 'small' })).toBe('bike');
    expect(chaseArt({ id: 'apc', size: 'large' })).toBe('carrier');
    expect(chaseArt({ id: 'tank', size: 'large' })).toBe('tank');
    expect(chaseArt({ id: 'gev', size: 'large' })).toBe('hover');
    expect(chaseArt({ id: 'helicopter', size: 'medium' })).toBe('flyer');
    expect(chaseArt({ id: 'car', size: 'medium' })).toBe('car');
    expect(chaseArt({ id: 'truck', size: 'large' })).toBe('truck');
    expect(chaseArt({ id: 'hauler', size: 'huge' })).toBe('car');
  });

  it('draws every one above its wheel line', () => {
    for (const art of Object.values(CHASE_ART)) expect(art.top).toBeLessThan(0);
  });
});
