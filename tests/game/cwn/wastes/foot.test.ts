import { describe, expect, it } from 'vitest';
import { barterFuel } from '../../../../src/game/cwn/wastes/barter.ts';
import { fuelSpace, noRoomForFuel, storeFuel } from '../../../../src/game/cwn/wastes/fuel.ts';
import { travelTo } from '../../../../src/game/cwn/wastes/journey.ts';
import { lowFuel } from '../../../../src/game/cwn/wastes/low-fuel.ts';
import { roadMapOffer } from '../../../../src/game/cwn/wastes/road-maps.ts';
import { beginFight, passBy } from '../../../../src/game/cwn/wastes/encounters.ts';
import { chase, driveOff } from '../../../../src/game/cwn/wastes/road.ts';
import {
  driveTo,
  fuelExit,
  fuelShortfall,
  refuel,
  scavengeFuel,
  step,
  takeExit,
} from '../../../../src/game/cwn/wastes/travel.ts';
import { threatKey, fightWays } from '../../../../src/game/cwn/wastes/threat.ts';
import { away, calm, crewOut, dice, rough, splitCrew, thugs } from './split-helpers.ts';

describe('a party on foot', () => {
  it('walks a hex in half a day and burns no fuel, rig wrecked or not', () => {
    const w = splitCrew(['c']);
    w.rig.hp = 0;
    const fuel = w.rig.fuel;
    expect(step(calm, w, { col: 2, row: 2 }, dice())).toBeNull();
    expect([w.position, w.steps, w.rig.fuel]).toEqual([{ col: 2, row: 2 }, 4, fuel]);
    // A highway hex is no quicker on foot.
    expect(step(calm, w, { col: 2, row: 1 }, dice())).toBeNull();
    expect(w.steps).toBe(8);
    expect(step(calm, w, { col: 1, row: 1 }, dice())).toBe('the day is spent: make camp');
    expect(step(calm, w, { col: 5, row: 1 }, dice())).toBe('the party can’t go there');
    expect(away(w).rigAt).toEqual({ col: 3, row: 2 });
  });

  it('travels on through the nights, without a thought for fuel', () => {
    const w = splitCrew([]);
    w.position = { col: 5, row: 2 };
    w.campPlan = { a: 'sleep' };
    w.rig.fuel = 0;
    expect(travelTo(calm, w, { col: 1, row: 1 }, dice())).toBeNull();

    expect(w.position).toEqual({ col: 1, row: 1 });
    expect(w.day).toBe(2);
    expect(w.log).toContain('The party reaches The Gate.');
    expect(travelTo(calm, w, { col: 1, row: 1 }, dice())).toBe('the party is already there');
  });

  it('meets the hex’s foes and fights them on foot', () => {
    const w = splitCrew(['c']);
    expect(driveTo(rough, w, { col: 2, row: 2 }, dice())).toBeNull();
    expect(w.encounter).toMatchObject({ entry: 0 });
    w.encounter = thugs();
    const b = beginFight(rough, w, dice(), true);
    expect(b.combatants.some((c) => c.kind === 'vehicle')).toBe(false);
    expect(b.combatants.filter((c) => c.kind === 'operator').map((c) => c.id)).toEqual(['a', 'b']);
    expect(b.combatants.find((c) => c.id === 'a')?.spareRounds).toBe(30);
    expect(fightWays(rough, w)).toEqual(['only']);
    expect(chase(rough, w, dice())).toBe('the rig is parked out of reach: fight on foot');
    expect(driveOff(rough, w, dice())).toBe('the rig is parked out of reach: fight on foot');
    expect(passBy(rough, w, dice())).toBe('they won’t let the party pass');
    w.encounter = { ...thugs(), hostile: false };
    expect(passBy(rough, w, dice())).toBeNull();
    expect(w.log.at(-1)).toBe('The party walks on.');
  });

  it('has the split in what a fight’s odds go by', () => {
    const w = splitCrew(['c']);
    w.encounter = thugs();
    const foot = threatKey(w);
    w.encounter = thugs('rig');
    expect(threatKey(w)).not.toBe(foot);
    expect(foot).toContain('"away"');
    const together = crewOut();
    together.encounter = thugs();
    expect(threatKey(together)).not.toContain('"away"');
  });

  it('carries fuel in jerrycans it shares with the rig, up to what it can carry', () => {
    const w = splitCrew([], { fuel: 1 });
    const most = calm.content.fuel.footUnits * 3;
    expect(fuelSpace(calm, w)).toEqual({ fuel: 0, spare: most - 1 });
    expect(storeFuel(calm, w, 2, 'fuel')).toBe(2);
    expect([away(w).fuel, w.rig.spare]).toEqual([3, 9]);
    w.position = { col: 1, row: 1 };
    w.crew = w.crew.map((o) => ({ ...o, cash: 5000 }));
    expect(refuel(calm, w, 'credits')).toBeNull();
    expect(away(w).fuel).toBeCloseTo(most);
    expect(w.log.at(-1)).toMatch(/^The party fills up at The Gate/);
    expect(refuel(calm, w, 'credits')).toBe('the party can carry no more fuel');
    expect(storeFuel(calm, w, 2.25, 'spare')).toBe(0);
    expect(w.log.at(-1)).toBe('The party can carry no more fuel and leaves 2.2 behind.');
    w.rig.spare = calm.content.fuel.spareUnits - 1;
    away(w).fuel = 0.5;
    expect(fuelSpace(calm, w)).toEqual({ fuel: 0, spare: 0.5 });
    w.rig.spare += 0.5;
    expect(noRoomForFuel(calm, w)).toBe('the jerrycans are full');
    expect(barterFuel(calm, w, 1)).toBe('no one here trades fuel');
  });

  it('has no use for driving advice, and can’t drive off the map or siphon for the tank', () => {
    const w = splitCrew([]);
    w.rig.fuel = 0;
    w.rig.spare = 0;
    expect([fuelExit(calm, w), fuelShortfall(calm, w), lowFuel(calm, w)]).toEqual([null, 0, null]);
    expect(scavengeFuel(calm, w, dice())).toBe('the rig is parked here: get back in first');
    w.position = { col: 5, row: 1 };
    expect(takeExit(calm, w, dice())).toBe('the rig is parked at 3,2: go back to it first');
    expect(roadMapOffer(calm, w)).toBeNull();
  });
});
