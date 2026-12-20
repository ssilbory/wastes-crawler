import { describe, expect, it } from 'vitest';
import type { WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { beginFight, endFight } from '../../../../src/game/cwn/wastes/encounters.ts';
import { encounterLine, raidedCamp } from '../../../../src/game/cwn/wastes/meetings.ts';
import { fightWays, threatKey, weighEncounter } from '../../../../src/game/cwn/wastes/threat.ts';
import { step } from '../../../../src/game/cwn/wastes/travel.ts';
import { campsInReach, driveIn, driveInProblem } from '../../../../src/game/cwn/wastes/drive-in.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { byCamp, campOf, JACKALS } from '../crawl/raid-helpers.ts';
import { ctx, kept, operator } from './helpers.ts';
import { withCaptive } from './passenger-helpers.ts';
import { away } from './split-helpers.ts';

const { hideout: jackals } = campOf();
const CAMP = { col: jackals.col, row: jackals.row };
/** A hex beside the Jackals' camp. */
const BESIDE = { col: 15, row: 4 };
const car = { model: 'car', hp: 30, fuel: 5, fault: false };

/** Three operators in the rig beside the Jackals' camp, its lead bought, six holding it. */
function beside(): WastesWorld {
  const w = newWastesWorld(
    ctx,
    ['a', 'b', 'c'].map((id) => operator(id)),
    createRng('drive'),
  );
  w.position = { ...BESIDE };
  w.leads = [JACKALS];
  w.hideouts = { [JACKALS]: { taken: false, defendersLeft: 6, ran: false } };
  return w;
}

/** The party out in the car on the camp's hex, b at the wheel. */
function inCar(): WastesWorld {
  const w = byCamp();
  w.fleet = [{ ...kept(car), driver: 'b' }];
  away(w).vehicle = 'vehicle-1';
  return w;
}

/** Drives in, then ends the fight as given: every defender down on a win, `fallen` on a loss. */
function fight(w: WastesWorld, winner: 'party' | 'enemy', fallen: string[] = [], escaped = false) {
  expect(driveIn(ctx, w, JACKALS)).toBeNull();
  const b = beginFight(ctx, w, createRng('fight'));
  for (const c of b.combatants) {
    const down = winner === 'party' ? c.side === 'enemy' : fallen.includes(c.id);
    if (down) Object.assign(c, { status: 'dead', hp: 0 });
  }
  Object.assign(b, { winner, escaped });
  endFight(ctx, w, b, createRng('after'));
  return b;
}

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
      "the rig can’t drive into the Chrome Jackals' camp: park it and go on foot",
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
    expect(
      encounterLine(ctx, w, w.encounter as NonNullable<WastesWorld['encounter']>),
    ).not.toHaveProperty('ride');
    expect(fightWays(ctx, w)).toEqual(['only']);
  });
});

describe('the end of a vehicle raid', () => {
  it('takes the camp on a win: spoils, loot, experience, and a wreck', () => {
    const w = beside();
    fight(w, 'party');
    expect(w.hideouts[JACKALS]).toEqual({ taken: true, defendersLeft: 0, ran: false });
    expect(w.position).toEqual(CAMP);
    expect(w.encounter).toBeNull();
    expect(w.log).toContain("The Chrome Jackals' camp is the crew’s; its motorcycle is a wreck.");
    expect(w.log.at(-1)).toBe("The crew earns 1 experience for taking the Chrome Jackals' camp.");
    expect(w.fleet).toEqual([]);
    expect(w.foes['npc:veteran-gang-bruiser']).toEqual({ met: 1, beaten: 1 });
  });

  it('names no wreck when the vehicle was driven off, and a party takes it', () => {
    const w = inCar();
    w.hideouts[JACKALS] = { taken: false, defendersLeft: 2, ran: true };
    fight(w, 'party');
    expect(w.log).toContain("The Chrome Jackals' camp is the party’s.");
  });

  it('leaves the camp held, those beaten gone, when the crew gets away', () => {
    const w = beside();
    fight(w, 'enemy', ['veteran-gang-bruiser-0', 'ride-0'], true);
    expect(w.hideouts[JACKALS]).toEqual({ taken: false, defendersLeft: 5, ran: false });
    expect(w.log.at(-1)).toBe("The Chrome Jackals' camp still holds.");
    expect(w.position).toEqual(BESIDE);
    expect(w.over).toBe(false);
  });

  it('lets the camp fall when no defender is left, the crew driven off', () => {
    const w = beside();
    w.hideouts[JACKALS] = { taken: false, defendersLeft: 1, ran: false };
    fight(w, 'enemy', ['veteran-gang-bruiser-0'], true);
    expect(w.hideouts[JACKALS]).toEqual({ taken: true, defendersLeft: 0, ran: false });
    expect(w.log.at(-1)).toBe("The Chrome Jackals' camp falls: none of its defenders is left.");
    expect(w.position).toEqual(BESIDE);
  });

  it('moves jobs on from the camp’s hex once it is won', () => {
    const w = withCaptive(beside());
    w.explored = {};
    fight(w, 'party');
    expect(Object.values(w.explored).flat()).not.toEqual([]);
  });

  it('counts the defenders beaten in a fight lost, and the crew is beaten', () => {
    const w = beside();
    driveIn(ctx, w, JACKALS);
    const b = beginFight(ctx, w, createRng('fight'));
    const npcs = b.combatants.filter((c) => c.side === 'enemy' && c.kind === 'npc');
    for (const c of [...npcs.slice(0, 2), ...b.combatants.filter((c) => c.side === 'party')])
      Object.assign(c, { status: 'dead', hp: 0 });
    b.winner = 'enemy';
    endFight(ctx, w, b, createRng('after'));
    expect(w.hideouts[JACKALS]).toEqual({ taken: false, defendersLeft: 4, ran: false });
    expect(w.over).toBe(true);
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
