import { describe, expect, it } from 'vitest';
import type { WastesContent, WastesEncounter } from '../../../../src/data/schemas/cwn/index.ts';
import { spellTurn } from '../../../../src/game/cwn/combat/conditions.ts';
import { gotAway } from '../../../../src/game/cwn/combat/harm.ts';
import { checkWinner } from '../../../../src/game/cwn/combat/round.ts';
import type { Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { beginFight, endFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import { leaveRig } from '../../../../src/game/cwn/wastes/leave.ts';
import {
  crewSide,
  fleetInFight,
  groupRides,
  guardSide,
  passengerSide,
} from '../../../../src/game/cwn/wastes/party-side.ts';
import { chase, driveOff } from '../../../../src/game/cwn/wastes/road.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { nth } from '../combat/helpers.ts';
import { withGuard } from './guard-helpers.ts';
import { kept, operator, tiny, tinyCtx } from './helpers.ts';

const bikers: WastesEncounter = {
  kind: 'npc',
  id: 'gang-member',
  count: 2,
  ride: { model: 'car', fittings: [], weapons: ['rifle'], crew: 2 },
  weight: 1,
  bullets: { count: 1, sides: 4, modifier: 0 },
  scrap: null,
  fuel: null,
};
const walkers: WastesEncounter = { ...bikers, ride: undefined, count: 1 };
const map = nth(tiny.maps, 0);
const content: WastesContent = {
  ...tiny,
  maps: [{ ...map, encounters: [...map.encounters, bikers, walkers] }, nth(tiny.maps, 1)],
};
const ctx: WastesContext = { ...tinyCtx, content };
const ROAD = map.encounters.length;
const FOOT = ROAD + 1;

const car = { model: 'car', hp: 30, fuel: 5, fault: false };
const bike = { model: 'motorcycle', hp: 10, fuel: 2, fault: false };

/** Four operators: c drives the car with d aboard, the motorcycle towed; foes in cars ahead. */
function convoy(entry = ROAD) {
  const ops = ['a', 'b', 'c', 'd'].map((id) => operator(id, { skills: { drive: 1 } }));
  const w = newWastesWorld(ctx, ops, createRng('w'));
  w.fleet = [{ ...kept(car), driver: 'c', riders: ['d'] }, kept(bike, 'vehicle-2')];
  w.encounter = { entry, count: 2, hostile: true, scouted: false, caught: false };
  return w;
}

describe('a convoy in a road fight', () => {
  it('fights a kept vehicle with its guns and working mods (CWN 3.9.4)', () => {
    const w = convoy();
    const v = nth(w.fleet, 0);
    v.weapons = ['rifle'];
    v.mods = ['augmented-armor', 'reinforced-chassis'];
    v.backlog = { 'reinforced-chassis': 1 };
    const fought = crewSide(ctx, w, 'close', true).find((c) => c.id === 'fleet-vehicle-1');
    // Augmented Armor's +3 works; Reinforced Chassis is out of upkeep and adds no hit points.
    expect(fought).toMatchObject({ armor: 6 + 3, maxHp: 30 });
    expect(fought?.weapons?.map((x) => x.id)).toEqual(['rifle']);
  });

  it('puts each driven kept vehicle in beside the rig, its driver and riders aboard', () => {
    const w = convoy();
    expect(fleetInFight(w).map((v) => v.uid)).toEqual(['vehicle-1']);
    expect(groupRides(w)).toBe(true);
    const side = crewSide(ctx, w, 'close', true);
    expect(side.filter((c) => c.kind === 'vehicle').map((c) => [c.id, c.name])).toEqual([
      ['rig', 'The Rig'],
      ['fleet-vehicle-1', 'Car'],
    ]);
    const aboard = side.filter((c) => c.kind === 'operator').map((c) => [c.id, c.aboard]);
    expect(aboard).toEqual([
      ['a', 'rig'],
      ['b', 'rig'],
      ['c', 'fleet-vehicle-1'],
      ['d', 'fleet-vehicle-1'],
    ]);
    expect(side.find((c) => c.id === 'c')?.driving).toBe(true);
  });

  it('leaves out a kept vehicle that is disabled, or whose driver isn’t there', () => {
    const w = convoy();
    nth(w.fleet, 0).hp = 0;
    expect(fleetInFight(w)).toEqual([]);
    w.rig.hp = 0;
    expect(groupRides(w)).toBe(false);
  });

  it('writes the kept vehicle’s hurts back, and disables it at 0 HP', () => {
    const w = convoy();
    const b = beginFight(ctx, w, createRng('road'));
    const mine = b.combatants.find((c) => c.id === 'fleet-vehicle-1');
    for (const c of b.combatants.filter((x) => x.side === 'enemy'))
      c.status = c.kind === 'vehicle' ? 'destroyed' : 'dead';
    Object.assign(mine ?? {}, { hp: 12 });
    b.winner = 'party';
    endFight(ctx, w, b, createRng('loot'));
    expect(nth(w.fleet, 0).hp).toBe(12);
    const again = convoy();
    const b2 = beginFight(ctx, again, createRng('road'));
    for (const c of b2.combatants.filter((x) => x.side === 'enemy'))
      c.status = c.kind === 'vehicle' ? 'destroyed' : 'dead';
    Object.assign(b2.combatants.find((c) => c.id === 'fleet-vehicle-1') ?? {}, { hp: 0 });
    b2.winner = 'party';
    endFight(ctx, again, b2, createRng('loot'));
    expect(nth(again.fleet, 0)).toMatchObject({ hp: 0, driver: null, riders: [] });
  });

  it('is lost when the last one standing ran under a spell, not in a vehicle', () => {
    const w = convoy();
    const b = beginFight(ctx, w, createRng('road'));
    const [runner, ...rest] = b.combatants.filter((c) => c.kind === 'operator');
    for (const c of rest) c.status = 'down';
    (runner as Combatant).spell.compelled = 'flee';
    spellTurn(b, scriptedRng([]), runner as Combatant);
    checkWinner(b);
    expect([runner?.status, b.winner, gotAway(b)]).toEqual(['fled', 'enemy', false]);
    endFight(ctx, w, b, scriptedRng([]));
    expect([w.over, w.log.at(-1)]).toEqual([true, 'The crew is lost in the wastes.']);
  });

  it('runs at the slowest vehicle’s pace, its driver at the wheel', () => {
    const w = convoy();
    w.fleet = [{ ...kept(bike), driver: 'c' }];
    const r = chase(ctx, w, scriptedRng([6, 6, 1, 1, 1, 1]));
    expect(r).toMatchObject({ driver: 'a' });
    expect(w.log.at(-1)).toBe('a floors it, and the convoy leaves them behind.');
    const caught = convoy();
    chase(ctx, caught, scriptedRng([1, 1, 6, 6, 6, 6]));
    expect(caught.log.at(-1)).toMatch(/^\w floors it, but 2 of them catch the convoy\.$/);
  });

  it('drives off from foes on foot unless a vehicle is stopped', () => {
    const w = convoy(FOOT);
    expect(driveOff(ctx, w, createRng('x'))).toBeNull();
    expect(w.log.at(-1)).toBe('The rig drives off.');
    let stopped = false;
    for (let i = 0; i < 40 && !stopped; i++) {
      const s = convoy(FOOT);
      nth(s.fleet, 0).hp = 1;
      driveOff(ctx, s, createRng(`s${i}`));
      if (s.encounter?.caught) {
        stopped = true;
        expect(s.log.at(-1)).toBe('The car is stopped, and the crew must fight on foot.');
      }
    }
    expect(stopped).toBe(true);
  });
});

describe('a party out in a kept vehicle', () => {
  const inCar = (entry = ROAD) => {
    const w = convoy(entry);
    w.encounter = null;
    withGuard(w, 'g');
    expect(leaveRig(ctx, w, { stay: ['a'], vehicle: 'vehicle-1' })).toBeNull();
    w.encounter = { entry, count: 2, hostile: true, scouted: false, caught: false };
    return w;
  };

  it('fights from its vehicle, all aboard, guards too; passengers stay with the rig', () => {
    const w = inCar();
    const side = crewSide(ctx, w, 'close', true);
    expect(side.filter((c) => c.kind === 'vehicle').map((c) => c.id)).toEqual(['fleet-vehicle-1']);
    expect(side.filter((c) => c.kind === 'operator').map((c) => c.aboard)).toEqual([
      'fleet-vehicle-1',
      'fleet-vehicle-1',
      'fleet-vehicle-1',
    ]);
    expect(guardSide(ctx, w, 'close', true).map((c) => c.aboard)).toEqual(['fleet-vehicle-1']);
    expect(passengerSide(ctx, w, 'close', true)).toEqual([]);
    expect(guardSide(ctx, w, 'close', false).map((c) => c.aboard)).toEqual([null]);
    Object.assign(nth(w.fleet, 0), { mods: ['engine-1'], backlog: { 'engine-1': 7 } });
    expect(chase(ctx, w, createRng('x'))).toBe(
      'the car has broken down: a mod went a week without upkeep',
    );
    nth(w.fleet, 0).hp = 0;
    expect(guardSide(ctx, w, 'close', true).map((c) => c.aboard)).toEqual([null]);
    expect(chase(ctx, w, createRng('x'))).toBe('the party’s vehicle is disabled');
  });

  it('puts the party aboard with no one at the wheel, and guards on foot with the rig down', () => {
    const w = inCar();
    Object.assign(nth(w.fleet, 0), { driver: null, riders: [] });
    const side = crewSide(ctx, w, 'close', true);
    expect(side.filter((c) => c.kind === 'operator').map((c) => c.aboard)).toEqual(
      Array(3).fill('fleet-vehicle-1'),
    );
    const together = convoy();
    withGuard(together, 'g');
    together.rig.hp = 0;
    expect(guardSide(ctx, together, 'close', true).map((c) => c.aboard)).toEqual([null]);
  });

  it('runs and drives off in it', () => {
    const w = inCar();
    expect(chase(ctx, w, scriptedRng([6, 6, 1, 1, 1, 1]))).toMatchObject({ driver: 'c' });
    expect(w.log.at(-1)).toBe('c floors it, and the car leaves them behind.');
    const f = inCar(FOOT);
    expect(driveOff(ctx, f, createRng('x'))).toBeNull();
    expect(f.log.at(-1)).toBe('The party drives off.');
  });
});
