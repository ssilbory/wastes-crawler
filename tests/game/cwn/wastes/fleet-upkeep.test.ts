import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { driven, towProblem } from '../../../../src/game/cwn/wastes/fleet.ts';
import { leaveRig } from '../../../../src/game/cwn/wastes/leave.ts';
import { upkeepPlan } from '../../../../src/game/cwn/wastes/mod-upkeep.ts';
import { nextSeq } from '../../../../src/game/cwn/wastes/modded-gear.ts';
import { fleetInFight } from '../../../../src/game/cwn/wastes/party-side.ts';
import { step } from '../../../../src/game/cwn/wastes/travel.ts';
import { brokenDown, keptUp, modSlots, upkeep } from '../../../../src/game/cwn/wastes/upkeep.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { kept, tinyCtx } from './helpers.ts';
import { shop, tech } from './mod-helpers.ts';

const car = { model: 'car', hp: 30, fuel: 5, fault: false };
const carOf = (w: WastesWorld) => w.fleet[0] as WastesWorld['fleet'][number];
/** Who keeps each mod, oldest first. */
const keepers = (w: WastesWorld) =>
  upkeepPlan(tinyCtx, w).mods.map((m) => `${m.name} on ${m.on}: ${m.tech ?? 'no one'}`);

/** A crew with a car in the fleet, both with no mods. */
function convoy(...crew: Parameters<typeof shop>[0]): WastesWorld {
  const w = shop(crew);
  w.fleet = [kept(car, 'vehicle-1')];
  return w;
}

describe('kept vehicles’ mod upkeep (CWN 2.8.3; Sam’s calls)', () => {
  it('shares the techs with the rig’s mods, oldest first, the rig’s first when as old', () => {
    // Fix-0 keeps up nothing; Fix-1 keeps up three mods.
    const w = convoy(tech('a', 1, { skills: { drive: 1 } }));
    w.rig.mods = ['engine-1', 'engine-2'];
    Object.assign(carOf(w), { mods: ['engine-1', 'chassis-1'], seq: [0, 5], factory: [] });
    expect(keepers(w)).toEqual([
      'Engine I on the rig: a',
      'Engine II on the rig: no one',
      'Engine I on the car: a',
      'Chassis I on the car: a',
    ]);
    expect([...keptUp(tinyCtx, w, 'vehicle-1')]).toEqual(['0', '1']);
    carOf(w).factory = ['engine-1'];
    expect(keepers(w)).toHaveLength(3);
    expect(modSlots(w, 'vehicle-1')).toEqual([
      { id: 'engine-1', factory: true, days: null },
      { id: 'chassis-1', factory: false, days: null },
    ]);
    expect(nextSeq(w)).toBe(6);
  });

  it('gives the party’s vehicle to the party’s techs, the rest to those with the rig', () => {
    const w = convoy(
      tech('a', 1, { skills: { drive: 1 } }),
      tech('b', 1, { skills: { drive: 1 } }),
    );
    w.fleet = [...w.fleet, kept(car, 'vehicle-2')];
    carOf(w).mods = ['engine-1'];
    (w.fleet[1] as WastesWorld['fleet'][number]).mods = ['chassis-1'];
    carOf(w).driver = 'a';
    expect(leaveRig(tinyCtx, w, { stay: ['b'], vehicle: 'vehicle-1' })).toBeNull();
    expect(keepers(w)).toEqual(['Engine I on the car: a', 'Chassis I on the car: b']);
  });

  it('counts days without, and a week without breaks the vehicle down: it’s towed', () => {
    const w = convoy(tech('a', 0), tech('b', 0));
    carOf(w).mods = ['engine-1'];
    carOf(w).driver = 'a';
    expect(driven(carOf(w))).toBe(true);
    upkeep(tinyCtx, w);
    expect(carOf(w).backlog).toEqual({ 'engine-1': 1 });
    expect(w.log).toContain("No one can keep up the car's Engine I; it stops working.");
    for (let i = 0; i < 6; i++) upkeep(tinyCtx, w);
    expect(w.log).toContain('A week without upkeep on its Engine I stops the car.');
    expect([brokenDown(w, 'vehicle-1'), brokenDown(w)]).toEqual([true, false]);
    expect(driven(carOf(w))).toBe(false);
    expect(fleetInFight(w)).toEqual([]);
    w.fleet = [...w.fleet, kept(car, 'vehicle-2')];
    expect(towProblem(tinyCtx, w)).toMatch(/^2 vehicles have no driver/);
  });

  it('stops a party out in a broken-down vehicle', () => {
    const w = convoy(tech('a', 0), tech('b', 0));
    w.position = { col: 2, row: 1 };
    carOf(w).driver = 'a';
    expect(leaveRig(tinyCtx, w, { stay: ['b'], vehicle: 'vehicle-1' })).toBeNull();
    carOf(w).mods = ['engine-1'];
    carOf(w).backlog = { 'engine-1': 7 };
    expect(fleetInFight(w)).toEqual([]);
    expect(step(tinyCtx, w, { col: 3, row: 1 }, createRng('s'))).toBe(
      'the car has broken down: a mod went a week without upkeep',
    );
  });
});
