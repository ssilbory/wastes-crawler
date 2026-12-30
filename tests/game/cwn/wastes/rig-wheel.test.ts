import { describe, expect, it } from 'vitest';
import type { WastesContent, WastesEncounter } from '../../../../src/data/schemas/cwn/index.ts';
import { beginFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import { assignDriver, rigHands, towProblem } from '../../../../src/game/cwn/wastes/fleet.ts';
import { leaveRig, rejoinRig } from '../../../../src/game/cwn/wastes/leave.ts';
import { loseOperator } from '../../../../src/game/cwn/wastes/losses.ts';
import { crewSide, groupRides, rigFights } from '../../../../src/game/cwn/wastes/party-side.ts';
import { driveOff, run } from '../../../../src/game/cwn/wastes/road.ts';
import { step } from '../../../../src/game/cwn/wastes/travel.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { fightFrom, fightVehicles } from '../../../../src/render/fleet-view.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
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
const map = nth(tiny.maps, 0);
const content: WastesContent = {
  ...tiny,
  maps: [{ ...map, encounters: [...map.encounters, bikers, { ...bikers, ride: undefined }] }],
};
const ctx: WastesContext = { ...tinyCtx, content };
const ROAD = map.encounters.length;
const WHEEL = 'no one is at the rig’s wheel: take someone out of a kept vehicle';
const RUN = 'no one is at the rig’s wheel: fight';

const car = { model: 'car', hp: 30, fuel: 5, fault: false };
const foes = (entry = ROAD) => ({ entry, count: 2, hostile: true, scouted: false, caught: false });

/** a drives the car and b keeps the rig. */
function pair() {
  const ops = ['a', 'b'].map((id) => operator(id, { skills: { drive: 1 } }));
  const w = newWastesWorld(ctx, ops, createRng('w'));
  w.fleet = [{ ...kept(car), driver: 'a' }];
  return w;
}

describe('a rig with no one left at its wheel', () => {
  it('sits out fights and won’t move once its driver dies, the car fighting alone', () => {
    const w = pair();
    expect([rigHands(w).map((o) => o.id), towProblem(ctx, w)]).toEqual([['b'], null]);
    loseOperator(w, 'b');
    expect([rigHands(w), towProblem(ctx, w)]).toEqual([[], WHEEL]);
    expect(step(ctx, w, { col: w.position.col + 1, row: w.position.row }, createRng('s'))).toBe(
      WHEEL,
    );
    w.encounter = foes();
    expect([rigFights(w), groupRides(w)]).toEqual([false, true]);
    const side = crewSide(ctx, w, 'close', true);
    expect(side.filter((c) => c.kind === 'vehicle').map((c) => c.id)).toEqual(['fleet-vehicle-1']);
    expect(beginFight(ctx, w, createRng('f')).combatants.some((c) => c.id === 'rig')).toBe(false);
    expect([fightVehicles(ctx, w), fightFrom(ctx, w)]).toEqual([
      'The crew fights from the car.',
      'the car',
    ]);
  });

  it('can’t run or drive off, and a disabled rig says so first', () => {
    const w = pair();
    loseOperator(w, 'b');
    w.encounter = foes();
    expect(run(ctx, w, createRng('r'))).toBe(RUN);
    w.encounter = foes(ROAD + 1);
    expect(driveOff(ctx, w, createRng('r'))).toBe(RUN);
    w.rig.hp = 0;
    expect(run(ctx, w, createRng('r'))).toBe('the rig is disabled');
  });

  it('comes back from a party that took everyone in a kept vehicle, until someone gets out', () => {
    const w = pair();
    nth(w.fleet, 0).riders = [];
    expect(leaveRig(ctx, w, { stay: [], vehicle: 'vehicle-1' })).toBeNull();
    nth(w.fleet, 0).riders = ['b'];
    expect(rejoinRig(ctx, w, createRng('j'))).toBeNull();
    expect([w.away, rigHands(w), towProblem(ctx, w)]).toEqual([null, [], WHEEL]);
    w.encounter = foes();
    expect(run(ctx, w, createRng('r'))).toBe(RUN);
    w.encounter = null;
    expect(assignDriver(ctx, w, 'vehicle-1', null)).toBeNull();
    expect(nth(w.fleet, 0)).toMatchObject({ driver: null, riders: [] });
    expect([rigHands(w).map((o) => o.id), towProblem(ctx, w)]).toEqual([['a', 'b'], null]);
  });
});
