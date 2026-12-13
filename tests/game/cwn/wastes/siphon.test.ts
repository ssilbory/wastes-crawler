import { expect, it } from 'vitest';
import type { WastesContent, WastesEncounter } from '../../../../src/data/schemas/cwn/index.ts';
import { beginFight, endFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { operator, tiny, tinyCtx } from './helpers.ts';

/** A gang in two Medium cars (5-unit tanks) who leave no loot of their own. */
const bikers: WastesEncounter = {
  kind: 'npc',
  id: 'gang-member',
  count: 2,
  ride: { model: 'car', fittings: [], weapons: ['rifle'], crew: 2 },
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
const ROAD = map.encounters.length;

function beaten(status: (vehicle: boolean, i: number) => 'destroyed' | 'dead' | 'fled' | 'up') {
  const w = newWastesWorld(ctx, [operator('a')], createRng('w'));
  w.encounter = { entry: ROAD, count: 2, hostile: true, scouted: false, caught: false };
  w.rig.spare = 0;
  const b = beginFight(ctx, w, createRng('road'));
  b.combatants
    .filter((x) => x.side === 'enemy')
    .forEach((c, i) => (c.status = status(c.kind === 'vehicle', i)));
  b.winner = 'party';
  endFight(ctx, w, b, createRng('loot'));
  return w;
}

it('siphons half of each beaten ride’s tank into the jerrycans', () => {
  const w = beaten((vehicle) => (vehicle ? 'destroyed' : 'dead'));
  expect(w.rig.spare).toBe(4);
  expect(w.log).toContain('The crew wins, and picks up 0 bullets, 0 scrap, and 4 fuel.');
});

it('siphons rides left standing, not rides that drove off', () => {
  const w = beaten((vehicle, i) => (vehicle ? (i === 0 ? 'up' : 'fled') : 'dead'));
  expect(w.rig.spare).toBe(2);
});

it('tops up the tank once the jerrycans are full', () => {
  const w = newWastesWorld(ctx, [operator('a')], createRng('w'));
  w.encounter = { entry: ROAD, count: 2, hostile: true, scouted: false, caught: false };
  w.rig.fuel = 0;
  const b = beginFight(ctx, w, createRng('road'));
  for (const c of b.combatants.filter((x) => x.side === 'enemy'))
    c.status = c.kind === 'vehicle' ? 'destroyed' : 'dead';
  b.winner = 'party';
  endFight(ctx, w, b, createRng('loot'));
  expect(w.rig).toMatchObject({ fuel: 4, spare: 30 });
});

it('siphons nothing from foes on foot', () => {
  const w = newWastesWorld(ctx, [operator('a')], createRng('w'));
  w.map = 'other';
  w.rig.spare = 0;
  w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
  const b = beginFight(ctx, w, createRng('j'));
  nth(b.combatants, 1).status = 'dead';
  b.winner = 'party';
  endFight(ctx, w, b, createRng('loot'));
  expect(w.rig.spare).toBe(0);
});
