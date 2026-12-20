import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { leaveProblem, leaveRig } from '../../../../src/game/cwn/wastes/leave.ts';
import { partyRides, partyVehicle, walking } from '../../../../src/game/cwn/wastes/party.ts';
import { calm, crewOut } from './split-helpers.ts';
import { kept, operator } from './helpers.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';

const car = { model: 'car', hp: 30, fuel: 5, fault: false };
const bike = { model: 'motorcycle', hp: 10, fuel: 2, fault: false };

function convoy(): WastesWorld {
  const w = crewOut();
  w.fleet = [kept(car), kept(bike, 'vehicle-2')];
  return w;
}

describe('leaving the rig in a kept vehicle', () => {
  it('fills the vehicle with the party, its driver at the wheel', () => {
    const w = convoy();
    w.fleet[0] = { ...kept(car), driver: 'c', riders: ['a'] };
    expect(leaveRig(calm, w, { stay: ['a'], vehicle: 'vehicle-1', fuel: 10 })).toBeNull();
    expect(w.fleet[0]).toMatchObject({ driver: 'c', riders: ['b'] });
    expect([partyRides(w), walking(w), partyVehicle(w)?.uid]).toEqual([true, false, 'vehicle-1']);
    expect([w.away?.fuel, w.rig.spare]).toEqual([10, 0]);
    expect(w.log.at(-1)).toMatch(/In the car with \d+ bullets: b, c\.$/);
  });

  it('puts the best driver at the wheel when its own driver stays', () => {
    const ops = [operator('a'), operator('b', { skills: { drive: 2 } }), operator('c')];
    const w = newWastesWorld(calm, ops, createRng('x'));
    w.fleet = [{ ...kept(car), driver: 'a' }];
    expect(leaveRig(calm, w, { stay: ['a'], vehicle: 'vehicle-1' })).toBeNull();
    expect(w.fleet[0]).toMatchObject({ driver: 'b', riders: ['c'] });
  });

  it('takes those who go out of the seats of the vehicles left with the rig', () => {
    const foot = convoy();
    foot.fleet = [
      { ...kept(car), driver: 'b', riders: ['a'] },
      { ...kept(car, 'vehicle-2'), driver: 'a', riders: ['c'] },
    ];
    expect(leaveRig(calm, foot, { stay: ['a'] })).toBeNull();
    expect(foot.fleet.map((v) => [v.driver, v.riders])).toEqual([
      [null, []],
      ['a', []],
    ]);
    const car2 = convoy();
    car2.fleet = [kept(car), { ...kept(bike, 'vehicle-2'), driver: 'b' }];
    expect(leaveRig(calm, car2, { stay: ['a'], vehicle: 'vehicle-1' })).toBeNull();
    expect(car2.fleet.map((v) => v.driver)).toEqual(['b', null]);
  });

  it('says why the party can’t go in it', () => {
    const w = convoy();
    expect(leaveProblem(calm, w, { stay: ['a'], vehicle: 'vehicle-9' })).toBe(
      'there’s no such vehicle',
    );
    expect(leaveProblem(calm, w, { stay: ['a'], vehicle: 'vehicle-2' })).toBe(
      'the motorcycle seats 1',
    );
    expect(leaveProblem(calm, w, { stay: ['a', 'b'], vehicle: 'vehicle-2' })).toBeNull();
    w.fleet[1] = { ...kept(bike, 'vehicle-2'), hp: 0 };
    expect(leaveProblem(calm, w, { stay: ['a', 'b'], vehicle: 'vehicle-2' })).toBe(
      'the motorcycle is disabled: a garage repairs it',
    );
    expect(leaveProblem(calm, w, { stay: ['a'], vehicle: 'vehicle-1', fuel: 11 })).toBe(
      'take from 0 to 10 fuel',
    );
    expect(leaveRig(calm, w, { stay: ['a'] })).toBeNull();
    expect(w.log.at(-1)).toMatch(/On foot with/);
  });
});
