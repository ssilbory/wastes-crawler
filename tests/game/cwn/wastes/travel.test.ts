import { describe, expect, it } from 'vitest';
import { around, route, viewOf } from '../../../../src/game/cwn/wastes/map.ts';
import {
  camp,
  driveTo,
  fuelExit,
  fuelShortfall,
  refuel,
  scavengeFuel,
  step,
  takeExit,
} from '../../../../src/game/cwn/wastes/travel.ts';
import {
  addLog,
  newWastesWorld,
  rigDesign,
  rigTank,
} from '../../../../src/game/cwn/wastes/world.ts';
import { builtSeats, stockSeats } from '../../../../src/game/cwn/wastes/rig-design.ts';
import { parseWastesWorld, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { ctx, operator, tiny, tinyCtx } from './helpers.ts';

const fresh = (ops = [operator('a')]) => newWastesWorld(tinyCtx, ops, createRng('t'));

it('spends the day scavenging only the fuel the rig needs for a neighboring hex', () => {
  const w = fresh();
  w.rig.fuel = 0;
  w.rig.spare = 0.5;
  const next = { col: 2, row: 1 };
  expect(step(tinyCtx, w, next, scriptedRng([]))).toBe('not enough fuel');
  expect(fuelShortfall(tinyCtx, w)).toBe(0.75);
  expect(scavengeFuel(tinyCtx, w, createRng('forage'))).toBeNull();
  expect(w).toMatchObject({ day: 2, steps: 0, rig: { fuel: 0.75, spare: 0.5 } });
  // The open ground beside the highway is still out of reach.
  expect(fuelShortfall(tinyCtx, w)).toBe(1.25);
  expect(step(tinyCtx, w, next, scriptedRng([6]))).toBeNull();
  expect(w).toMatchObject({ position: next, rig: { fuel: 0, spare: 0 } });
  w.over = true;
  expect(scavengeFuel(tinyCtx, w, scriptedRng([]))).toBe('the game is over');
});

it('shows the reachable highway when an off-road first step costs more than the fuel left', () => {
  const w = fresh();
  w.rig.fuel = 0;
  w.rig.spare = 1.25;
  const road = { col: 2, row: 1 };
  expect(fuelExit(tinyCtx, w, { col: 1, row: 0 })).toEqual({
    reachable: road,
    routeBlocked: true,
  });
  expect(fuelExit(tinyCtx, w, road)?.routeBlocked).toBe(false);
  // From the upper edge the first passable neighbor is dirt, then comes the highway.
  w.position = { col: 1, row: 0 };
  expect(fuelExit(tinyCtx, w)?.reachable).toEqual(road);
});

it('scavenges enough to cross open ground when no road hex is adjacent', () => {
  const w = fresh();
  w.map = 'city-edge';
  w.position = { col: 12, row: 7 };
  w.rig.fuel = w.rig.spare = 0;
  const rng = createRng('no-road');
  expect(fuelShortfall(ctx, w)).toBe(2.5);
  expect(scavengeFuel(ctx, w, rng)).toBeNull();
  expect(w.rig.fuel).toBe(2.5);
  w.rig.hp = 0;
  w.rig.fuel = 0;
  expect(fuelExit(ctx, w)).toBeNull();
  expect(fuelShortfall(ctx, w)).toBe(0);
});

it('only scavenges somewhere the rig can drive onward', () => {
  const w = fresh();
  w.rig.fuel = w.rig.spare = 0;
  const isolated = {
    ...tinyCtx,
    content: {
      ...tiny,
      maps: tiny.maps.map((map) => ({ ...map, terrain: ['MMM', 'MpM', 'MMM'] })),
    },
  };
  expect(fuelExit(isolated, w)).toBeNull();
  expect(fuelShortfall(isolated, w)).toBe(0);
  expect(scavengeFuel(isolated, w, scriptedRng([]))).toBe('the rig is not stranded for fuel');
  expect(w.day).toBe(1);
});

it('does not collect fuel if infection takes the crew during scavenging', () => {
  const w = fresh();
  w.rig.fuel = w.rig.spare = 0;
  w.infected = ['a'];
  w.strain = { a: 99 };
  expect(scavengeFuel(tinyCtx, w, createRng('infected'))).toBeNull();
  expect(w).toMatchObject({ over: true, rig: { fuel: 0, spare: 0 } });
});

it('stops driving when the last operator turns, before meeting the scouted foes', () => {
  const w = fresh();
  w.steps = 1;
  w.infected = ['a'];
  w.strain = { a: 100 };
  w.scouted = { '2,1': 0 };
  expect(driveTo(tinyCtx, w, { col: 3, row: 1 }, scriptedRng([]))).toBeNull();
  expect(w).toMatchObject({ over: true, encounter: null, position: { col: 2, row: 1 } });
});

it('can recover a disabled rig without a Tool Rack at a workshop', () => {
  const rng = createRng('repair');
  const w = newWastesWorld(tinyCtx, [operator('a')], rng, false, 'wastes', {
    model: 'car',
    fittings: [],
    weapons: [],
  });
  w.rig.hp = 0;
  w.position = { col: 2, row: 1 };
  expect(step(tinyCtx, w, { col: 1, row: 1 }, rng)).toMatch(/needs a Tool Rack or a workshop/);
  expect(camp(tinyCtx, w, rng)).toBeNull();
  expect(w.rig.hp).toBe(0);
  w.position = { col: 1, row: 1 };
  expect(camp(tinyCtx, w, rng)).toBeNull();
  expect(w.rig.hp).toBe(1);
});

describe('the map', () => {
  it('reads terrain, danger, sites, and exits', () => {
    const v = viewOf(tiny, 'tiny');
    expect(v).toMatchObject({ width: 6, height: 3 });
    expect(v.terrain({ col: 0, row: 0 }).name).toBe('The City Wall');
    expect(v.passable({ col: 0, row: 1 })).toBe(false);
    expect(v.passable({ col: 9, row: 1 })).toBe(false);
    expect(v.danger({ col: 2, row: 1 })).toBe('road');
    expect(v.danger({ col: 5, row: 2 })).toBe('dangerous');
    expect(v.site({ col: 1, row: 1 })?.name).toBe('The Gate');
    expect(v.site({ col: 2, row: 1 })).toBeNull();
    expect(v.exit({ col: 5, row: 1 })?.name).toBe('the east road');
    expect(v.exit({ col: 4, row: 1 })).toBeNull();
    expect(() => viewOf(tiny, 'nope')).toThrow(/unknown map/);
    expect(around(v, { col: 0, row: 0 }).length).toBe(3);
  });

  it('routes along the highway and around lakes, or finds no way', () => {
    const v = viewOf(tiny, 'tiny');
    expect(route(v, { col: 1, row: 1 }, { col: 5, row: 1 }, tiny.travel)).toEqual([
      { col: 2, row: 1 },
      { col: 3, row: 1 },
      { col: 4, row: 1 },
      { col: 5, row: 1 },
    ]);
    expect(route(v, { col: 1, row: 1 }, { col: 4, row: 0 }, tiny.travel)).toBeNull();
    const walled = {
      ...v,
      passable: (h: { col: number; row: number }) =>
        (h.col === 1 && h.row === 1) || (h.col === 3 && h.row === 2),
    };
    expect(route(walled, { col: 1, row: 1 }, { col: 3, row: 2 }, tiny.travel)).toBeNull();
  });
});

describe('a new game', () => {
  it('starts at the gate with a full tank and the crew’s bullets in the rig', () => {
    const a = operator('a', {
      inventory: [
        ...operator('a').inventory,
        { kind: 'gear', id: 'ammunition-per-round', quantity: 20 },
      ],
    });
    const w = fresh([a, operator('b')]);
    expect(w).toMatchObject({
      map: 'tiny',
      position: { col: 1, row: 1 },
      day: 1,
      steps: 0,
      stash: { bullets: 20, scrap: 0 },
      rig: { fuel: 30, spare: 30, mods: ['supplementary-tanks', 'extra-seating'], backlog: {} },
    });
    expect(w.crew[0]?.inventory.some((i) => i.id === 'ammunition-per-round')).toBe(false);
    expect(w.explored.tiny).toContain('3,1');
    expect(w.log).toEqual(['Day 1. The crew rolls out of The Gate in the rig.']);
    expect(newWastesWorld(ctx, [operator('a')], createRng('t')).log[0]).toMatch(/Gate Nine/);
    const offSite = { ...tinyCtx, content: { ...tiny, start: { map: 'tiny', col: 2, row: 1 } } };
    expect(newWastesWorld(offSite, [operator('a')], createRng('t')).log[0]).toMatch(
      /out of the city/,
    );
  });

  it('needs a crew the rig can carry', () => {
    expect(() => fresh([])).toThrow(/at least one/);
    // The stock rig counts its factory Extra Seating (2.8.4, 3.9.4); a built copy of it doesn't.
    expect(stockSeats(tinyCtx)).toBe(10);
    expect(builtSeats(tinyCtx, rigDesign(tinyCtx))).toBe(6);
    expect(() => fresh(Array.from({ length: 11 }, (_, i) => operator(`o${i}`)))).toThrow(
      /carries 10/,
    );
    expect(rigTank(tinyCtx)).toBe(10);
  });

  it('round-trips its save, and rejects a broken one', () => {
    const w = fresh();
    expect(parseWastesWorld(wastesWorldText(w))).toEqual(w);
    expect(parseWastesWorld(null)).toBeNull();
    expect(parseWastesWorld('{')).toBeNull();
    expect(parseWastesWorld('{}')).toBeNull();
  });

  it('keeps the log to 200 lines', () => {
    const w = fresh();
    for (let i = 0; i < 210; i++) addLog(w, `line ${i}`);
    expect(w.log).toHaveLength(200);
    expect(w.log[199]).toBe('line 209');
  });
});

describe('driving (Sam’s calls: Speed, Fuel)', () => {
  it('spends an eighth of a day and of a day’s fuel per highway hex, two off it', () => {
    const w = fresh();
    expect(step(tinyCtx, w, { col: 2, row: 1 }, scriptedRng([2]))).toBeNull();
    expect(w).toMatchObject({ position: { col: 2, row: 1 }, steps: 1, rig: { fuel: 28.75 } });
    expect(step(tinyCtx, w, { col: 2, row: 0 }, scriptedRng([2]))).toBeNull();
    expect(w).toMatchObject({ steps: 3, rig: { fuel: 26.25 } });
    step(tinyCtx, w, { col: 2, row: 1 }, scriptedRng([2]));
    step(tinyCtx, w, { col: 1, row: 1 }, scriptedRng([2]));
    expect(w.log.at(-1)).toBe('The rig reaches The Gate.');
  });

  it('refuses what the rig can’t do', () => {
    const w = fresh();
    expect(step(tinyCtx, w, { col: 3, row: 1 }, scriptedRng([]))).toBe('the rig can’t go there');
    expect(step(tinyCtx, w, { col: 0, row: 1 }, scriptedRng([]))).toBe('the rig can’t go there');
    w.steps = 8;
    expect(step(tinyCtx, w, { col: 2, row: 1 }, scriptedRng([]))).toBe(
      'the day is spent: make camp',
    );
    w.steps = 0;
    w.rig = { ...w.rig, fuel: 1, spare: 0.5 };
    expect(step(tinyCtx, w, { col: 2, row: 1 }, scriptedRng([2]))).toBeNull();
    expect(w.rig).toMatchObject({ fuel: 0, spare: 0.25 });
    expect(step(tinyCtx, w, { col: 3, row: 1 }, scriptedRng([]))).toBe('not enough fuel');
    w.over = true;
    expect(step(tinyCtx, w, { col: 3, row: 1 }, scriptedRng([]))).toBe('the game is over');
    w.over = false;
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(step(tinyCtx, w, { col: 3, row: 1 }, scriptedRng([]))).toBe(
      'deal with the encounter first',
    );
  });

  it('meets what waits in a hex, or what a scout saw there', () => {
    const w = fresh();
    // Off the highway: 1 in 2; the first line of the table; a hostile reaction.
    step(tinyCtx, w, { col: 2, row: 2 }, scriptedRng([1, 1, 1, 1]));
    expect(w.encounter).toEqual({
      entry: 0,
      count: 2,
      hostile: true,
      scouted: false,
      caught: false,
    });
    const s = fresh();
    s.scouted = { '2,1': -1, '3,1': 1 };
    step(tinyCtx, s, { col: 2, row: 1 }, scriptedRng([]));
    expect(s.encounter).toBeNull();
    step(tinyCtx, s, { col: 3, row: 1 }, scriptedRng([2]));
    expect(s.encounter).toMatchObject({ entry: 1, scouted: true, hostile: true });
    expect(s.scouted).toEqual({});
  });

  it('drives a route until it arrives, meets something, or must stop', () => {
    const w = fresh();
    expect(driveTo(tinyCtx, w, { col: 5, row: 1 }, scriptedRng([2, 2, 2, 2]))).toBeNull();
    expect(w.position).toEqual({ col: 5, row: 1 });
    expect(driveTo(tinyCtx, w, { col: 4, row: 0 }, scriptedRng([]))).toBe('there’s no way there');
    const met = fresh();
    expect(driveTo(tinyCtx, met, { col: 5, row: 1 }, scriptedRng([2, 1, 1, 6, 6]))).toBeNull();
    expect(met.position).toEqual({ col: 3, row: 1 });
    const tired = fresh();
    tired.steps = 7;
    expect(driveTo(tinyCtx, tired, { col: 5, row: 1 }, scriptedRng([2]))).toBe(
      'the day is spent: make camp',
    );
  });
});

describe('camping, highways, and fuel', () => {
  it('ends the day, heals the crew, and recharges drones', () => {
    const w = fresh([operator('a', { hp: 1 })]);
    w.dronesFlown = ['a:0'];
    w.scouted = { '2,1': -1 };
    expect(camp(tinyCtx, w, createRng('c'))).toBeNull();
    expect(w).toMatchObject({ day: 2, steps: 0, dronesFlown: [], scouted: {} });
    expect(w.crew[0]?.hp).toBe(2);
    w.crew = w.crew.map((o) => ({ ...o, hp: o.maxHp }));
    camp(tinyCtx, w, createRng('c'));
    expect(w.crew[0]?.hp).toBe(w.crew[0]?.maxHp);
    w.over = true;
    expect(camp(tinyCtx, w, createRng('c'))).toBe('the game is over');
  });

  it('takes a highway off the map', () => {
    const w = fresh();
    expect(takeExit(tinyCtx, w, createRng('x'))).toBe('no highway leaves the map here');
    w.position = { col: 5, row: 1 };
    expect(takeExit(tinyCtx, w, createRng('x'))).toBeNull();
    expect(w).toMatchObject({ map: 'other', position: { col: 0, row: 0 } });
    expect(w.log.at(-1)).toBe('The rig takes the east road: Other.');
    w.over = true;
    expect(takeExit(tinyCtx, w, createRng('x'))).toBe('the game is over');
  });

  it('fills up at a gate, in bullets, scrap, or credits', () => {
    const w = fresh([operator('a', { cash: 100 }), operator('b', { cash: 100 })]);
    expect(refuel(tinyCtx, w, 'bullets')).toBe('the tank and the jerrycans are full');
    w.rig = { ...w.rig, fuel: 25, spare: 25 };
    expect(refuel(tinyCtx, w, 'bullets')).toBe("that's 100 bullets, and the rig holds 0");
    w.stash = { ...w.stash, bullets: 120, scrap: 3 };
    expect(refuel(tinyCtx, w, 'bullets')).toBeNull();
    expect(w).toMatchObject({ stash: { bullets: 20 }, rig: { fuel: 30, spare: 30 } });
    w.rig = { ...w.rig, fuel: 25, spare: 30 };
    expect(refuel(tinyCtx, w, 'scrap')).toBe("that's 5 scrap, and the rig holds 3");
    w.rig = { ...w.rig, fuel: 20, spare: 15 };
    expect(refuel(tinyCtx, w, 'credits')).toBe("that's $250, and the crew has $200");
    w.rig = { ...w.rig, fuel: 20, spare: 30 };
    expect(refuel(tinyCtx, w, 'credits')).toBeNull();
    expect(w.crew.map((o) => o.cash)).toEqual([0, 100]);
    w.position = { col: 2, row: 1 };
    expect(refuel(tinyCtx, w, 'credits')).toBe('there’s no fuel for sale here');
    w.over = true;
    expect(refuel(tinyCtx, w, 'credits')).toBe('the game is over');
  });

  it('sells a smaller amount, filling the tank before the jerrycans', () => {
    const w = fresh();
    w.rig.fuel = 29;
    w.rig.spare = 25;
    w.stash.bullets = 20;
    expect(refuel(tinyCtx, w, 'bullets', 6.1)).toBe('that much fuel won’t fit');
    expect(refuel(tinyCtx, w, 'bullets', Infinity)).toBe('enter a positive amount of fuel');
    expect(refuel(tinyCtx, w, 'bullets', 0)).toBe('enter a positive amount of fuel');
    expect(refuel(tinyCtx, w, 'bullets', 3)).toBe("that's 30 bullets, and the rig holds 20");
    expect(w).toMatchObject({ rig: { fuel: 29, spare: 25 }, stash: { bullets: 20 } });
    expect(refuel(tinyCtx, w, 'bullets', 0.5)).toBeNull();
    expect(w).toMatchObject({ rig: { fuel: 29.5, spare: 25 }, stash: { bullets: 15 } });
    expect(refuel(tinyCtx, w, 'bullets', 1.5)).toBeNull();
    expect(w).toMatchObject({ rig: { fuel: 30, spare: 26 }, stash: { bullets: 0 } });
  });

  it.each([
    [17.4, 126],
    [29.9, 1],
  ])('charges the exact whole-dollar total after buying %s units and filling up', (units, left) => {
    const w = fresh();
    w.rig.fuel = 0;
    w.stash.bullets = 300;
    expect(refuel(tinyCtx, w, 'bullets', units)).toBeNull();
    expect(w.stash.bullets).toBe(left);
    expect(refuel(tinyCtx, w, 'bullets')).toBeNull();
    expect(w).toMatchObject({ rig: { fuel: 30, spare: 30 }, stash: { bullets: 0 } });
  });
});
