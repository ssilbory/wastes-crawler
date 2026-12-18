import { describe, expect, it } from 'vitest';
import { autoResolve } from '../../../../src/game/cwn/combat/ai.ts';
import { foeName, meet, rollEncounter } from '../../../../src/game/cwn/wastes/meetings.ts';
import { beginFight, endFight, haul, passBy } from '../../../../src/game/cwn/wastes/encounters.ts';
import { scout, scouts } from '../../../../src/game/cwn/wastes/scout.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { wastesCells, wastesPixels } from '../../../../src/render/wastes-view.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { nth } from '../combat/helpers.ts';
import { ctx, operator, tiny, tinyCtx } from './helpers.ts';

const roach = { model: 'hummingbird', fittings: [], weapons: [], hp: 5, focusGear: false };
const fresh = (ops = [operator('a')]) => newWastesWorld(tinyCtx, ops, createRng('e'));

describe('meeting foes (CWN 5.1.0)', () => {
  it('rolls the hex’s odds and the table', () => {
    const w = fresh();
    expect(rollEncounter(tinyCtx, w, { col: 2, row: 1 }, scriptedRng([2]))).toBe(-1);
    expect(rollEncounter(tinyCtx, w, { col: 2, row: 2 }, scriptedRng([1, 2]))).toBe(1);
  });

  it('names foes and machines', () => {
    expect(foeName(tinyCtx, nth(nth(tiny.maps, 0).encounters, 0))).toBe('Unaffiliated Street Thug');
    expect(foeName(tinyCtx, nth(nth(tiny.maps, 0).encounters, 1))).toBe('Feral Roach');
  });

  it('reads the reaction; machines always attack', () => {
    const w = fresh();
    meet(tinyCtx, w, 0, false, scriptedRng([4, 4]));
    expect(w.encounter).toEqual({
      entry: 0,
      count: 2,
      hostile: false,
      scouted: false,
      caught: false,
    });
    expect(w.log.at(-1)).toBe('2 × Unaffiliated Street Thug watch the rig pass (neutral).');
    meet(tinyCtx, w, 1, true, scriptedRng([2]));
    expect(w.encounter).toEqual({
      entry: 1,
      count: 2,
      hostile: true,
      scouted: true,
      caught: false,
    });
    expect(w.log.at(-1)).toBe('2 × Feral Roach, seen coming, move to attack.');
    expect(w.foes).toEqual({
      'npc:unaffiliated-street-thug': { met: 1, beaten: 0 },
      'machine:feral-roach': { met: 1, beaten: 0 },
    });
  });

  it('counts a won fight against the foes, but not one fled or lost', () => {
    const w = fresh([operator('a'), operator('b')]);
    const fight = (winner: 'party' | 'enemy', escaped: boolean) => {
      meet(tinyCtx, w, 1, false, scriptedRng([2]));
      const b = beginFight(tinyCtx, w, createRng('f'));
      b.winner = winner;
      b.escaped = escaped;
      endFight(tinyCtx, w, b, scriptedRng([]));
    };
    fight('party', false);
    fight('enemy', true);
    expect(w.foes).toEqual({ 'machine:feral-roach': { met: 2, beaten: 1 } });
    fight('enemy', false);
    expect(w.foes).toEqual({ 'machine:feral-roach': { met: 3, beaten: 1 } });
  });

  it('counts the meeting with a won fight a first-version save left waiting', () => {
    const w = fresh([operator('a'), operator('b')]);
    w.encounter = { entry: 1, count: 2, hostile: true, scouted: false, caught: false };
    const b = beginFight(tinyCtx, w, createRng('f'));
    b.winner = 'party';
    endFight(tinyCtx, w, b, scriptedRng([]));
    expect(w.foes).toEqual({ 'machine:feral-roach': { met: 1, beaten: 1 } });
  });

  it('lets the rig drive past the peaceable only', () => {
    const w = fresh();
    expect(passBy(tinyCtx, w, scriptedRng([]))).toBe('there is no one here');
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(passBy(tinyCtx, w, scriptedRng([]))).toBe('they won’t let the rig pass');
    w.encounter.hostile = false;
    expect(passBy(tinyCtx, w, scriptedRng([]))).toBeNull();
    expect(w.encounter).toBeNull();
  });
});

describe('fighting an encounter', () => {
  it('gives foes on foot initiative when the crew attacks from a working rig', () => {
    const w = fresh([operator('a'), operator('b')]);
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    const mounted = beginFight(tinyCtx, w, scriptedRng([]), true);
    expect(mounted.first).toBe('enemy');
    expect(mounted.combatants.filter((c) => c.aboard === 'rig').map((c) => c.id)).toEqual([
      'a',
      'b',
    ]);
    expect(mounted.log[0]).toBe('The side on foot wins initiative.');
    w.rig.hp = 0;
    const disabled = beginFight(tinyCtx, w, scriptedRng([8, 8, 1]), true);
    expect(disabled.first).toBe('party');
    expect(disabled.combatants.every((c) => c.aboard === null && c.kind !== 'vehicle')).toBe(true);
  });

  it('lines up the crew, their working drones, and the foes, sharing out the bullets', () => {
    const w = fresh([operator('a', { drones: [roach, { ...roach, hp: 0 }] }), operator('b')]);
    w.stash.bullets = 7;
    w.encounter = { entry: 1, count: 2, hostile: true, scouted: true, caught: false };
    const b = beginFight(tinyCtx, w, createRng('f'));
    expect(b.combatants.map((c) => [c.id, c.band, c.spareRounds])).toEqual([
      ['a', 'far', 4],
      ['a-drone-0', 'far', 0],
      ['b', 'far', 3],
      ['feral-roach-0', 'far', null],
      ['feral-roach-1', 'far', null],
    ]);
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(beginFight(tinyCtx, w, createRng('f')).combatants.at(-1)).toMatchObject({
      kind: 'npc',
      band: 'close',
    });
    w.encounter = null;
    expect(() => beginFight(tinyCtx, w, createRng('f'))).toThrow(/no encounter/);
  });

  it('brings a won fight home: wounds, drones, bullets spent, and loot', () => {
    const w = fresh([
      operator('a', {
        drones: [roach, { ...roach, hp: 0 }],
        skills: { ...operator('a').skills, heal: 0 },
      }),
      operator('b', { skills: { heal: 2 } }),
      operator('c'),
    ]);
    w.stash.bullets = 30;
    w.rig.fuel = 28;
    w.encounter = { entry: 1, count: 1, hostile: true, scouted: false, caught: false };
    const b = beginFight(tinyCtx, w, createRng('g'));
    const a = nth(b.combatants, 0);
    const drone = nth(b.combatants, 1);
    const c = nth(b.combatants, 3);
    const foe = nth(b.combatants, 4);
    a.hp = 3;
    nth(a.weapons, 0).loaded = 4;
    drone.hp = 2;
    c.status = 'mortal';
    foe.status = 'destroyed';
    b.winner = 'party';
    // b stabilizes c; the roach leaves 3 scrap and 2 fuel.
    endFight(tinyCtx, w, b, scriptedRng([6, 6, 3, 2]));
    expect(w.crew.map((o) => o.hp)).toEqual([3, nth(w.crew, 1).maxHp, 1]);
    expect(nth(w.crew, 0).drones.map((d) => d.hp)).toEqual([2, 0]);
    expect(w.stash).toEqual({
      bullets: 28,
      scrap: 3,
      components: 0,
      supplies: 0,
      remoteLinks: 0,
      paydata: [],
      cargo: [],
      implants: [],
      magic: [],
      grimoires: [],
      vehicles: [],
    });
    expect(w.encounter).toBeNull();
    expect(w.rig).toMatchObject({ fuel: 30, spare: 30 });
    expect(w.log.at(-1)).toBe('The crew wins, and picks up 0 bullets, 3 scrap, and 2 fuel.');
  });

  it('recovers the early raiders’ fuel and scrap, including with full jerrycans', () => {
    const w = newWastesWorld(ctx, [operator('a')], createRng('salvage'));
    w.rig.fuel = 0;
    const roadGangers = ctx.content.maps
      .find((map) => map.id === w.map)
      ?.encounters.find((foe) => foe.id === 'gang-member' && !foe.ride);
    if (!roadGangers) throw new Error('Missing early gang encounter');
    expect(haul(ctx, w, roadGangers, 2, scriptedRng([1, 1, 1, 1, 1, 1]))).toEqual({
      bullets: 2,
      scrap: 4,
      fuel: 8,
    });
    expect(w.rig).toMatchObject({ fuel: 8, spare: 30 });
  });

  it('loses the dying with no medic, counts fled foes out, and ends a beaten crew', () => {
    const w = fresh([operator('a'), operator('b')]);
    w.encounter = { entry: 0, count: 2, hostile: true, scouted: false, caught: false };
    const b = beginFight(tinyCtx, w, createRng('h'));
    nth(b.combatants, 0).status = 'mortal';
    nth(b.combatants, 2).status = 'fled';
    nth(b.combatants, 3).status = 'dead';
    b.winner = 'party';
    endFight(tinyCtx, w, b, scriptedRng([2]));
    expect(w.crew.map((o) => o.id)).toEqual(['b']);
    expect(w.log).toContain('a dies of their wounds.');
    expect(w.stash.bullets).toBe(2);
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    const lost = beginFight(tinyCtx, w, createRng('i'));
    nth(lost.combatants, 0).status = 'down';
    lost.winner = 'enemy';
    endFight(tinyCtx, w, lost, scriptedRng([]));
    expect(w).toMatchObject({ over: true });
    expect(nth(w.crew, 0).hp).toBe(1);
    expect(w.log.at(-1)).toBe('The crew is lost in the wastes.');
  });

  it('goes on after the rig gets away (Driving for range), with no spoils', () => {
    const w = fresh([operator('a')]);
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    const b = beginFight(tinyCtx, w, createRng('k'));
    nth(b.combatants, 0).status = 'fled';
    b.escaped = true;
    b.winner = 'enemy';
    endFight(tinyCtx, w, b, scriptedRng([]));
    expect([w.over, w.encounter, w.crew.length]).toEqual([false, null, 1]);
  });

  it('says nothing of loot when there is none', () => {
    const w = fresh();
    w.map = 'other';
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    const b = beginFight(tinyCtx, w, createRng('j'));
    nth(b.combatants, 1).status = 'dead';
    b.winner = 'party';
    endFight(tinyCtx, w, b, scriptedRng([]));
    expect(w.log.at(-1)).toBe('The crew wins.');
  });

  it('plays out a real fight end to end', () => {
    const w = fresh([operator('a'), operator('b'), operator('c')]);
    w.encounter = { entry: 0, count: 2, hostile: true, scouted: false, caught: false };
    const rng = createRng('real');
    const b = beginFight(tinyCtx, w, rng);
    autoResolve(b, rng);
    endFight(tinyCtx, w, b, rng);
    expect(w.encounter).toBeNull();
  });
});

describe('scouting (Sam’s call: Drone scouting)', () => {
  it('lists flying drones with a pilot, once a day', () => {
    const w = fresh([
      operator('a', { drones: [roach, { ...roach, model: 'roach' }, { ...roach, hp: 0 }] }),
      operator('b', { skills: {}, drones: [roach] }),
    ]);
    expect(scouts(tinyCtx, w)).toEqual([{ operator: 'a', drone: 0, name: "a's Hummingbird" }]);
    expect(scout(tinyCtx, w, 'a', 1, scriptedRng([]))).toBe('that drone can’t fly now');
    // Five passable neighbors: one ambush to the south-east.
    expect(scout(tinyCtx, w, 'a', 0, scriptedRng([2, 2, 2, 1, 1, 2]))).toBeNull();
    expect(Object.values(w.scouted).filter((v) => v >= 0)).toHaveLength(1);
    expect(w.log.at(-1)).toMatch(/^a's Hummingbird scouts ahead: Unaffiliated Street Thug at /);
    expect(scouts(tinyCtx, w)).toEqual([]);
    w.dronesFlown = [];
    expect(scout(tinyCtx, w, 'a', 0, scriptedRng([]))).toBeNull();
    expect(w.log.at(-1)).toMatch(/Street Thug at/);
    w.dronesFlown = [];
    w.scouted = Object.fromEntries(Object.keys(w.scouted).map((k) => [k, -1]));
    scout(tinyCtx, w, 'a', 0, scriptedRng([]));
    expect(w.log.at(-1)).toBe("a's Hummingbird scouts ahead: nothing moving.");
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(scout(tinyCtx, w, 'a', 0, scriptedRng([]))).toBe('not now');
  });
});

describe('drawing the wastes', () => {
  it('draws known hexes, fog, the rig, the route, sites, highways, and exits', () => {
    const w = fresh();
    w.explored.tiny = ['1,1', '2,1', '5,1', '0,0'];
    const cells = wastesCells(w, tiny, [{ col: 2, row: 1 }], { col: 5, row: 1 }, 10);
    const at = (key: string) =>
      nth(
        cells.filter((c) => c.key === key),
        0,
      );
    expect(cells).toHaveLength(18);
    expect(at('1,1')).toMatchObject({
      party: true,
      site: 'The Gate',
      siteKind: 'gate',
      glyph: 'p',
      road: true,
      terrain: 'plains',
      visited: true,
    });
    expect(at('2,1')).toMatchObject({
      route: true,
      terrainName: 'Scrubland',
      label: 'Scrubland (2,1)',
    });
    expect(at('5,1')).toMatchObject({ destination: true, exit: 'the east road' });
    expect(at('0,0')).toMatchObject({ terrain: 'peaks', terrainName: 'The City Wall' });
    expect(at('3,2')).toMatchObject({
      terrain: null,
      label: 'Unexplored (3,2)',
      glyph: null,
      siteKind: null,
      exit: null,
      site: null,
    });
    expect(wastesCells(w, tiny, [], null, 10).some((c) => c.destination)).toBe(false);
    expect(wastesPixels(tiny, 'tiny', 10)).toEqual({ width: 95, height: 61 });
    w.explored = {};
    expect(wastesCells(w, tiny, [], null, 10).every((c) => c.terrain === null)).toBe(true);
  });
});
