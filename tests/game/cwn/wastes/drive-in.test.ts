import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { beginFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import { encounterLine, raidedCamp } from '../../../../src/game/cwn/wastes/meetings.ts';
import { fightWays, threatKey, weighEncounter } from '../../../../src/game/cwn/wastes/threat.ts';
import { step } from '../../../../src/game/cwn/wastes/travel.ts';
import {
  afterDriveIn,
  campsInReach,
  driveIn,
  driveInCost,
  driveInProblem,
} from '../../../../src/game/cwn/wastes/drive-in.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { byCamp, JACKALS } from '../crawl/raid-helpers.ts';
import { BESIDE, beside, CAMP, inCar, jackals, limited } from './drive-in-helpers.ts';
import { ctx, operator } from './helpers.ts';
import { away } from './split-helpers.ts';

describe('whether the crew can drive into a camp', () => {
  it('lists the held camps it knows beside it', () => {
    const w = beside();
    expect(campsInReach(ctx, w).map((h) => h.id)).toEqual([JACKALS]);
    expect(driveInProblem(ctx, w, JACKALS)).toBeNull();
    w.position = { col: 13, row: 4 };
    expect(campsInReach(ctx, w)).toEqual([]);
    const none = 'there’s no held camp beside the crew to drive into';
    expect(driveInProblem(ctx, w, JACKALS)).toBe(none);
    w.position = { ...BESIDE };
    w.hideouts[JACKALS] = { taken: true, defendersLeft: 0, ran: false };
    expect(driveInProblem(ctx, w, JACKALS)).toBe(none);
    w.hideouts = {};
    w.leads = [];
    expect(driveInProblem(ctx, w, JACKALS)).toBe(none);
  });

  it('is refused at a camp no one is left to hold', () => {
    const w = beside();
    w.hideouts[JACKALS] = { taken: false, defendersLeft: 0, ran: false };
    expect(driveIn(ctx, w, JACKALS)).toBe('no one is left holding the camp');
    expect(w.encounter).toBeNull();
  });

  it('keeps plain travel out: driving in is the deliberate act', () => {
    const w = beside();
    expect(step(ctx, w, CAMP, createRng('d'))).toBe(
      "travel won’t take the rig into the Chrome Jackals' camp: park it and go on foot, or drive in from beside it",
    );
  });

  it('is refused mid-encounter, with no driver, out of time, or out of fuel', () => {
    const w = beside();
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(driveInProblem(ctx, w, JACKALS)).toBe('deal with the encounter first');
    w.encounter = null;
    w.rig.hp = 0;
    expect(driveInProblem(ctx, w, JACKALS)).toMatch(/^the rig is disabled/);
    w.rig.hp = 10;
    w.steps = ctx.content.travel.stepsPerDay;
    expect(driveInProblem(ctx, w, JACKALS)).toBe('the day is spent: make camp');
    w.steps = 0;
    w.rig.fuel = w.rig.spare = 0;
    expect(driveInProblem(ctx, w, JACKALS)).toMatch(/fuel/);
  });

  it('leaves a party on foot or in a stolen vehicle to raid on foot', () => {
    const w = byCamp();
    expect(driveInProblem(ctx, w, JACKALS)).toBe(
      'the party is on foot: raid the camp on foot, or bring a vehicle',
    );
    away(w).ride = { model: 'motorcycle', hp: 4, fuel: 0, fault: false };
    expect(driveInProblem(ctx, w, JACKALS)).toBe(
      'the party is in a stolen vehicle: drive it to the rig, or leave it',
    );
  });

  it('lets a party drive in from the camp’s hex in its kept vehicle, at no cost', () => {
    const w = inCar();
    const steps = w.steps;
    expect(driveIn(ctx, w, JACKALS)).toBeNull();
    expect(w.steps).toBe(steps);
    expect(w.log.at(-1)).toBe(
      "The party drives into the Chrome Jackals' camp: 6 × Veteran Gang Bruiser and their motorcycle come at it.",
    );
    const fresh = inCar();
    (fresh.fleet[0] as WastesWorld['fleet'][number]).driver = null;
    expect(driveIn(ctx, fresh, JACKALS)).toBe('the party needs someone at the wheel of the car');
  });
});

describe('driving into a camp', () => {
  it('spends the hex’s time and fuel and meets the whole camp', () => {
    const w = beside();
    const fuel = w.rig.fuel;
    expect(driveIn(ctx, w, JACKALS)).toBeNull();
    expect(w.steps).toBeGreaterThan(0);
    expect(w.rig.fuel).toBeLessThan(fuel);
    expect(w.position).toEqual(BESIDE);
    expect(w.encounter).toEqual({
      entry: 0,
      count: 6,
      hostile: true,
      scouted: false,
      caught: true,
      raid: JACKALS,
    });
    expect(w.foes['npc:veteran-gang-bruiser']).toEqual({ met: 1, beaten: 0 });
  });

  it('meets no more than come out, or everyone once fewer are left', () => {
    const met = (left: number) => {
      const w = beside();
      w.hideouts[JACKALS] = { taken: false, defendersLeft: left, ran: false };
      expect(driveIn(limited(4), w, JACKALS)).toBeNull();
      const foes = beginFight(limited(4), w, createRng('fight')).waves ?? [];
      const later = foes.reduce((n, x) => n + x.combatants.length, 0);
      expect(w.log.at(-1)).toContain(`${w.encounter?.count} × Veteran Gang Bruiser`);
      expect(later).toBeLessThan(4);
      return w.encounter?.count;
    };
    expect([met(6), met(4), met(3)]).toEqual([4, 4, 3]);
  });

  it('stops if the last operator turns on the way', () => {
    const w = beside();
    w.crew = [operator('a')];
    w.infected = ['a'];
    w.strain = { a: 100 };
    w.steps = 1;
    expect(driveIn(ctx, w, JACKALS)).toBeNull();
    expect([w.over, w.encounter]).toEqual([true, null]);
  });

  it('fights the camp’s vehicle and defenders, the crew in the rig', () => {
    const w = beside();
    driveIn(ctx, w, JACKALS);
    const b = beginFight(ctx, w, createRng('fight'));
    const foes = b.combatants.filter((c) => c.side === 'enemy');
    expect(foes[0]).toMatchObject({ kind: 'vehicle', name: 'Motorcycle', band: 'close' });
    expect(b.combatants.find((c) => c.id === 'rig')).toMatchObject({ side: 'party' });
    expect(b.ground).toBeUndefined();
    expect(fightWays(ctx, w)).toEqual(['only']);
  });

  it('meets them on foot, and first, when a runner drove the vehicle off', () => {
    const w = beside();
    w.hideouts[JACKALS] = { taken: false, defendersLeft: 3, ran: true };
    expect(driveIn(ctx, w, JACKALS)).toBeNull();
    expect(w.log.at(-1)).toBe(
      "The rig drives into the Chrome Jackals' camp: 3 × Veteran Gang Bruiser come at it.",
    );
    const b = beginFight(ctx, w, createRng('fight'));
    expect(b.combatants.some((c) => c.side === 'enemy' && c.kind === 'vehicle')).toBe(false);
    expect([b.first, b.ground]).toEqual(['enemy', undefined]);
    expect(
      encounterLine(ctx, w, w.encounter as NonNullable<WastesWorld['encounter']>),
    ).not.toHaveProperty('ride');
    expect(fightWays(ctx, w)).toEqual(['only']);
  });
});

describe('weighing a drive into a camp first', () => {
  it('sees the world as the drive would leave it, and spends nothing', () => {
    const w = beside();
    const before = structuredClone(w);
    const after = afterDriveIn(ctx, w, JACKALS) as WastesWorld;
    expect(w).toEqual(before);
    expect(driveIn(ctx, w, JACKALS)).toBeNull();
    expect(after).toEqual(w);
    expect(threatKey(after)).toBe(threatKey(w));
    expect(driveInCost(ctx, before, jackals)).toEqual({
      steps: w.steps - before.steps,
      fuel: expect.closeTo(before.rig.fuel - w.rig.fuel, 9) as number,
    });
  });

  it('costs a party on the camp’s hex nothing, nor one on foot any fuel', () => {
    expect(driveInCost(ctx, inCar(), jackals)).toEqual({ steps: 0, fuel: 0 });
    expect(driveInCost(ctx, byCamp(), jackals)).toEqual({ steps: 0, fuel: 0 });
  });

  it('has no fight to weigh when the crew can’t go, or won’t get there', () => {
    const w = beside();
    w.rig.fuel = w.rig.spare = 0;
    expect(afterDriveIn(ctx, w, JACKALS)).toBeNull();
    const turning = beside();
    Object.assign(turning, {
      crew: [operator('a')],
      infected: ['a'],
      strain: { a: 100 },
      steps: 1,
    });
    expect(afterDriveIn(ctx, turning, JACKALS)).toBeNull();
    expect(turning.over).toBe(false);
  });
});

describe('a raid’s line of foes', () => {
  it('is the camp’s defenders in its vehicle, else the table’s line', () => {
    const w = beside();
    const raid = { entry: 0, raid: JACKALS };
    expect(raidedCamp(ctx, raid)?.id).toBe(JACKALS);
    expect(encounterLine(ctx, w, raid)).toMatchObject({
      ...jackals.foes,
      ride: { model: 'motorcycle', crew: 1 },
    });
    const table = encounterLine(ctx, w, { entry: 0 });
    expect(encounterLine(ctx, w, { entry: 0, raid: 'nowhere' })).toEqual(table);
    expect(raidedCamp(ctx, { raid: 'nowhere' })).toBeNull();
  });

  it('is weighed by trial fights to the end', () => {
    const w = beside();
    expect(driveIn(ctx, w, JACKALS)).toBeNull();
    const [only, ...rest] = weighEncounter(ctx, w, 3);
    expect(rest).toEqual([]);
    expect(only).toMatchObject({ way: 'only' });
    expect(only?.winRate).toBeGreaterThanOrEqual(0);
  });

  it('keys its threat apart from a meeting on the road', () => {
    const w = beside();
    w.encounter = { entry: 0, count: 6, hostile: true, scouted: false, caught: true };
    const road = threatKey(w);
    w.encounter.raid = JACKALS;
    expect(threatKey(w)).not.toBe(road);
  });
});
