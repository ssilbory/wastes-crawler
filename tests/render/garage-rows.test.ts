import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../src/data/schemas/cwn/index.ts';
import { leaveRig } from '../../src/game/cwn/wastes/leave.ts';
import { garageReason, garageRows, garageTargets, roomLine } from '../../src/render/garage-rows.ts';
import { kept, tinyCtx } from '../game/cwn/wastes/helpers.ts';
import { shop, tech } from '../game/cwn/wastes/mod-helpers.ts';

const car = { model: 'car', hp: 30, fuel: 5, fault: false };
const bike = { model: 'motorcycle', hp: 10, fuel: 2, fault: false };
const carOf = (w: WastesWorld) => w.fleet[0] as WastesWorld['fleet'][number];

/** A tech at the garage with two cars and a motorcycle in the fleet. */
function convoy(): WastesWorld {
  const w = shop([tech('a', 3, { skills: { drive: 3 } }), tech('b', 1)]);
  w.fleet = [kept(car, 'vehicle-1'), kept(car, 'vehicle-2'), kept(bike, 'vehicle-3')];
  return w;
}

describe('the vehicles a garage can work on', () => {
  it('lists the rig, then each kept vehicle by model and state', () => {
    const w = convoy();
    carOf(w).driver = 'b';
    expect(garageTargets(tinyCtx, w)).toEqual([
      { ref: 'rig', name: 'The rig', problem: null },
      { ref: 'vehicle-1', name: 'Car 1 · driven', problem: null },
      { ref: 'vehicle-2', name: 'Car 2 · towed', problem: null },
      { ref: 'vehicle-3', name: 'Motorcycle · towed', problem: null },
    ]);
    carOf(w).mods = ['engine-1'];
    carOf(w).backlog = { 'engine-1': 7 };
    expect(garageTargets(tinyCtx, w)[1]?.name).toBe('Car 1 · broken down, towed');
  });

  it('says why one with the other group can’t be worked on', () => {
    const w = convoy();
    carOf(w).driver = 'a';
    expect(leaveRig(tinyCtx, w, { stay: ['b'], vehicle: 'vehicle-1' })).toBeNull();
    expect(garageTargets(tinyCtx, w).map((t) => [t.name, t.problem])).toEqual([
      ['The rig', 'the rig is parked here: get back in first'],
      ['Car 1 · with the party', null],
      ['Car 2 · towed', 'it’s with the rig: go back to it first'],
      ['Motorcycle · towed', 'it’s with the rig: go back to it first'],
    ]);
    const rows = garageRows(tinyCtx, w, 'vehicle-2');
    expect(rows.filter((r) => r.line.includes('go back to it first'))).toEqual([]);
    expect(garageReason(w, 'vehicle-2')).toBe('It’s with the rig: go back to it first.');
    expect(garageReason(w, 'vehicle-1')).toBeNull();
  });

  it('says once that nothing can be done with a fight waiting, or the game over', () => {
    const w = convoy();
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(garageReason(w, 'rig')).toBe('Deal with the encounter first.');
    const builds = garageRows(tinyCtx, w).filter((r) => r.key.startsWith('build-'));
    expect(builds.length).toBeGreaterThan(0);
    for (const { line, does } of builds) {
      expect(does.problem).toBe('deal with the encounter first');
      expect(line).not.toMatch(/encounter/);
    }
    w.over = true;
    expect(garageReason(w, 'vehicle-1')).toBe('The game is over.');
  });
});

describe('a garage’s rows for a kept vehicle', () => {
  it('lists its mods and what could be built on it, priced from its model', () => {
    const w = convoy();
    carOf(w).mods = ['engine-1'];
    const rows = garageRows(tinyCtx, w, 'vehicle-1');
    expect(rows[0]).toMatchObject({
      line: 'On Car 1: Engine I · kept up',
      does: { kind: 'strip', id: 'engine-1', problem: null },
    });
    const chassis = rows.find((r) => r.key === 'build-chassis-1');
    expect(chassis?.line).toBe('Build: Chassis I · $3,250');
    expect(garageRows(tinyCtx, w).some((r) => r.line.startsWith('On the car'))).toBe(false);
    carOf(w).weapons = ['rifle'];
    // Engine I adds 2 Power to the car's 3; a rifle mount takes 1 Mass.
    expect(roomLine(tinyCtx, w, 'vehicle-1')).toBe('Power 0/5 · Mass 1/7 · Hardpoints 1/1');
  });

  it('falls back to the rig for a vehicle the crew no longer has', () => {
    const w = convoy();
    expect(garageRows(tinyCtx, w, 'gone')).toEqual(garageRows(tinyCtx, w));
  });

  it('says a free mod works only while its Ace Driver is aboard', () => {
    const w = convoy();
    carOf(w).ace = { mod: 'chassis-1', driver: 'a' };
    const ace = () => garageRows(tinyCtx, w, 'vehicle-1').find((r) => r.key === 'ace-fitted');
    expect(ace()?.line).toBe('On Car 1: Chassis I · not working: a isn’t aboard');
    carOf(w).driver = 'a';
    expect(ace()?.line).toBe('On Car 1: Chassis I · a’s free mod, no upkeep');
  });
});
