import { describe, expect, it } from 'vitest';
import type { Operator } from '../../../../src/data/schemas/cwn/index.ts';
import {
  canWork,
  hasMedkit,
  jobBonus,
  jobCheck,
  jobDifficulty,
} from '../../../../src/game/cwn/wastes/camp-checks.ts';
import {
  confirmPlan,
  patients,
  planFor,
  sanitizePlan,
  suggestCampPlan,
} from '../../../../src/game/cwn/wastes/camp-plan.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { ctx, operator, tinyCtx } from './helpers.ts';

// Sam's calls (docs/rules-adaptation.md, Chrome Wastes: Camp).
const medkit = { kind: 'gear' as const, id: 'kit-medkit', quantity: 1 };
const op = (id: string, patch: Partial<Operator> = {}) => operator(id, { foci: [], ...patch });
const fixer = () => op('fixer', { skills: { fix: 1 } });
const doc = (kit = true) => op('doc', { skills: { heal: 1 }, inventory: kit ? [medkit] : [] });
const world = (crew: Operator[], c = tinyCtx) => newWastesWorld(c, crew, createRng('p'));

describe('a camp job’s check (CWN 2.3.0)', () => {
  it('adds the skill, or -1 untrained, and the better attribute', () => {
    expect(jobBonus(tinyCtx, op('a'), 'watch')).toBe(1);
    expect(jobBonus(tinyCtx, op('a'), 'rig')).toBe(-1);
    expect(jobBonus(tinyCtx, doc(), 'patch')).toBe(1);
    expect(jobCheck(tinyCtx, op('a'), 'watch', scriptedRng([3, 4]))).toBe(8);
  });

  it('is against 8 plus the map’s depth', () => {
    const w = world([op('a')], ctx);
    expect(jobDifficulty(ctx, w)).toBe(8);
    w.map = 'dead-suburbs';
    expect(jobDifficulty(ctx, w)).toBe(9);
    w.map = 'dragon-wastes';
    expect(jobDifficulty(ctx, w)).toBe(10);
  });

  it('knows who can work, who has a medkit, and who first aid can help', () => {
    expect(canWork(op('a', { hp: 0 }))).toBe(false);
    expect([hasMedkit(doc()), hasMedkit(doc(false))]).toEqual([true, false]);
    const w = world([op('a', { hp: 3 }), op('b', { hp: 2 }), op('c')]);
    w.strain.b = 99;
    expect(patients(tinyCtx, w).map((o) => o.id)).toEqual(['a']);
  });
});

describe('the camp plan', () => {
  it('suggests the best hands for the rig, first aid, the watch, and scavenging', () => {
    const w = world([fixer(), doc(), op('a', { hp: 3 }), op('b', { skills: { survive: 1 } })]);
    w.rig.hp = 20;
    expect(suggestCampPlan(tinyCtx, w)).toEqual({
      fixer: 'rig',
      doc: 'patch',
      a: 'watch',
      b: 'scavenge',
    });
  });

  it('leaves the rig and first aid alone when nothing needs them, and the rest asleep', () => {
    const w = world([op('a'), op('b', { skills: {} }), op('c', { skills: {} })]);
    expect(suggestCampPlan(tinyCtx, w)).toEqual({ a: 'watch', b: 'scavenge', c: 'sleep' });
    const hurt = world([op('a', { hp: 1 }), doc(false)]);
    expect(suggestCampPlan(tinyCtx, hurt)).toEqual({ a: 'watch', doc: 'scavenge' });
  });

  it('gives the first of equals the job, and the downed sleep', () => {
    const w = world([op('a'), op('b'), op('down', { hp: 0 })]);
    expect(suggestCampPlan(tinyCtx, w)).toEqual({ a: 'watch', b: 'scavenge', down: 'sleep' });
    expect(suggestCampPlan(tinyCtx, world([op('a')]))).toEqual({ a: 'watch' });
  });

  it('keeps a plan to the crew: the gone dropped, the new and the downed asleep', () => {
    const w = world([op('a'), op('new'), op('down', { hp: 0 })]);
    const plan = sanitizePlan(tinyCtx, w, { a: 'rig', gone: 'watch', down: 'scavenge' });
    expect(plan).toEqual({ a: 'rig', new: 'sleep', down: 'sleep' });
  });

  it('starts from the last plan confirmed, else the suggested one', () => {
    const w = world([op('a'), op('b', { skills: {} })]);
    expect(planFor(tinyCtx, w)).toEqual({ a: 'watch', b: 'scavenge' });
    confirmPlan(tinyCtx, w, { a: 'sleep', b: 'rig', gone: 'watch' });
    expect(w.campPlan).toEqual({ a: 'sleep', b: 'rig' });
    w.crew = [...w.crew, op('c')];
    expect(planFor(tinyCtx, w)).toEqual({ a: 'sleep', b: 'rig', c: 'sleep' });
  });
});
