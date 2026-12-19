import { describe, expect, it } from 'vitest';
import {
  WastesWorldSchema,
  type Operator,
  type WastesWorld,
} from '../../../../src/data/schemas/cwn/index.ts';
import { BULLETS } from '../../../../src/game/cwn/combat/setup.ts';
import { accessOf } from '../../../../src/game/cwn/hacking.ts';
import { effortMaxOf } from '../../../../src/game/cwn/magic.ts';
import { joinCrew, joinLevel, joinProblem } from '../../../../src/game/cwn/wastes/recruit.ts';
import { parseWastesWorld, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import { stockSeats } from '../../../../src/game/cwn/wastes/rig-design.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { operatorSheet } from '../../../../src/game/cwn/sheet.ts';
import { FAST_XP } from '../../../../src/rules/cwn/advancement.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { cwn, rules } from '../fixture.ts';
import { mage, summoner } from '../mage-fixture.ts';
import { ctx, operator } from './helpers.ts';

const world = (crew: Operator[] = [operator('a')], magic = false) =>
  newWastesWorld(ctx, crew, createRng('join'), magic);
const withBullets = (id: string, quantity: number, patch: Partial<Operator> = {}) => {
  const o = operator(id, patch);
  return { ...o, inventory: [...o.inventory, { kind: 'gear' as const, id: BULLETS, quantity }] };
};
const levels = (w: ReturnType<typeof world>, ...ls: number[]) => {
  w.crew = ls.map((level, i) => operator(`c${i}`, { level }));
};

describe('who can join a game under way (Sam’s calls, Joining a game)', () => {
  it('joins only at a settlement or a gate', () => {
    const w = world();
    expect(joinProblem(ctx, w, operator('b'))).toBeNull();
    w.position = { col: 3, row: 12 };
    expect(joinProblem(ctx, w, operator('b'))).toBe('operators join at a settlement or a gate');
    w.position = { col: 12, row: 7 };
    expect(joinProblem(ctx, w, operator('b'))).toBe('operators join at a settlement or a gate');
    w.position = { col: 14, row: 12 };
    expect(joinProblem(ctx, w, operator('b'))).toBeNull();
  });

  it('waits out an encounter and ends with the game', () => {
    const w = world();
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(joinProblem(ctx, w, operator('b'))).toBe('deal with the encounter first');
    w.encounter = null;
    w.over = true;
    expect(joinProblem(ctx, w, operator('b'))).toBe('the game is over');
  });

  it('needs a seat in the rig', () => {
    const limit = stockSeats(ctx);
    const w = world(Array.from({ length: limit }, (_, i) => operator(`c${i}`)));
    expect(joinProblem(ctx, w, operator('b'))).toBe(`the rig carries ${limit}`);
    w.rig.mods.push('extra-seating');
    expect(joinProblem(ctx, w, operator('b'))).toBeNull();
    w.rig.backlog['extra-seating'] = 1;
    expect(joinProblem(ctx, w, operator('b'))).toBe(`the rig carries ${limit}`);
    w.crew.pop();
    expect(joinProblem(ctx, w, operator('b'))).toBeNull();
  });

  it('takes an operator made with magic only into a game with magic on', () => {
    expect(joinProblem(ctx, world(), mage())).toBe('Rook needs a game with magic on');
    expect(joinProblem(ctx, world([operator('a')], true), mage())).toBeNull();
  });

  it('takes each operator once, the dead included', () => {
    const w = world([operator('a'), operator('b')]);
    expect(joinProblem(ctx, w, operator('a'))).toBe('a is already in the crew');
    w.crew = w.crew.filter((o) => o.id !== 'a');
    expect(joinProblem(ctx, w, operator('a'))).toBe('a has already been in this crew');
  });

  it('leaves the world alone when refused', () => {
    const w = world();
    w.over = true;
    const before = structuredClone(w);
    expect(joinCrew(ctx, w, operator('b'), createRng('x'))).toBe('the game is over');
    expect(w).toEqual(before);
  });
});

describe('joining the crew', () => {
  it('takes the world’s own copy, its bullets into the rig’s pool', () => {
    const w = world([withBullets('a', 10)]);
    expect(w.stash.bullets).toBe(10);
    const b = withBullets('b', 20);
    const living = structuredClone(w.living);
    expect(joinCrew(ctx, w, b, createRng('x'))).toBeNull();
    expect(w.crew.map((o) => o.id)).toEqual(['a', 'b']);
    expect(w.stash.bullets).toBe(30);
    expect(w.crew[1]?.inventory.some((i) => i.id === BULLETS)).toBe(false);
    expect(b.inventory.some((i) => i.id === BULLETS)).toBe(true);
    expect(w.crew[1]).not.toBe(b);
    expect(w.living).toEqual(living);
    expect(w.enlisted).toEqual(['a', 'b']);
    expect(w.access.b).toBe(accessOf(cwn, rules, operator('b')));
    expect(w.log.at(-1)).toBe('b joins the crew.');
    expect(joinProblem(ctx, w, b)).toBe('b is already in the crew');
  });

  it('starts their Effort and cyber upkeep from the day they join', () => {
    const w = world([operator('a')], true);
    w.day = 10;
    const care = ctx.content.cyberCare;
    const skinmod = [{ id: 'skinmod', complication: null }];
    const m = mage();
    expect(joinCrew(ctx, w, m, createRng('x'))).toBeNull();
    expect(joinCrew(ctx, w, summoner(), createRng('x'))).toBeNull();
    expect(joinCrew(ctx, w, operator('c', { cyber: skinmod }), createRng('x'))).toBeNull();
    const wired = operator('d', { cyber: skinmod, edges: ['wired', 'on-target'] });
    expect(joinCrew(ctx, w, wired, createRng('x'))).toBeNull();
    expect(w.effort).toEqual({
      mage: effortMaxOf(cwn, m, operatorSheet(cwn, rules, m).modifiers, rules.mods),
    });
    expect(w.summonEffort).toEqual({ sum: 1 });
    expect(w.cyberCare).toEqual({
      'c:skinmod': { due: 10 + care.intervalDays, malfunction: null },
      'd:skinmod': { due: 10 + care.wiredFirstDays, malfunction: null },
    });
  });

  it('records the crew aboard in a save from before enlisting was kept', () => {
    const w = world([operator('a'), operator('b')]);
    const old = JSON.parse(wastesWorldText(w)) as Record<string, unknown>;
    delete old.enlisted;
    expect(WastesWorldSchema.parse(old).enlisted).toEqual([]);
    const parsed = parseWastesWorld(JSON.stringify(old)) as WastesWorld;
    expect(parsed.enlisted).toEqual(['a', 'b']);
    parsed.crew = parsed.crew.filter((o) => o.id !== 'a');
    expect(joinProblem(ctx, parsed, operator('a'))).toBe('a has already been in this crew');
    expect(joinCrew(ctx, parsed, operator('c'), createRng('x'))).toBeNull();
    expect(parsed.enlisted).toEqual(['a', 'b', 'c']);
  });
});

describe('the level an operator joins at', () => {
  it('is the crew’s average, rounded down, less one', () => {
    const w = world();
    levels(w, 2, 3);
    expect(joinLevel(w, operator('b'))).toBe(1);
    levels(w, 5, 6, 6);
    expect(joinLevel(w, operator('b'))).toBe(4);
    levels(w, 3, 4);
    expect(joinLevel(w, operator('b'))).toBe(2);
  });

  it('is never below 1', () => {
    const w = world();
    expect(joinLevel(w, operator('b'))).toBe(1);
    expect(joinCrew(ctx, w, operator('b'), createRng('x'))).toBeNull();
    expect(w.crew[1]).toMatchObject({ level: 1, xp: 0 });
  });

  it('keeps a higher-level operator’s level and experience', () => {
    const w = world();
    levels(w, 3, 4);
    const veteran = operator('b', { level: 4, xp: 20 });
    expect(joinLevel(w, veteran)).toBe(4);
    expect(joinCrew(ctx, w, veteran, createRng('x'))).toBeNull();
    expect(w.crew.at(-1)).toMatchObject({ level: 4, xp: 20 });
    expect(w.log.at(-1)).toBe('b joins the crew.');
  });

  it('takes each level as usual, its points and picks left to spend', () => {
    const w = world();
    levels(w, 6, 6);
    const b = operator('b');
    expect(joinCrew(ctx, w, b, createRng('x'))).toBeNull();
    const joined = w.crew.at(-1) as Operator;
    expect(joined).toMatchObject({
      level: 5,
      xp: FAST_XP[4],
      skillPoints: b.skillPoints + 12,
      pendingFoci: 2,
      pendingEdges: 1,
      skills: b.skills,
    });
    expect(joined.maxHp).toBeGreaterThan(b.maxHp);
    expect(joined.hp).toBe(joined.maxHp);
    expect(w.log.at(-1)).toBe('b joins the crew at level 5.');
  });

  it('rolls the new hit points with the dice it is given', () => {
    const w = world();
    levels(w, 4, 4);
    // Levels 2 and 3 roll 2d6 and 3d6, each die +2 for Hard to Kill.
    expect(joinCrew(ctx, w, operator('b'), scriptedRng([6, 6, 6, 6, 6]))).toBeNull();
    expect(w.crew.at(-1)).toMatchObject({ level: 3, maxHp: 24, hp: 24 });
  });
});
