import { expect, it } from 'vitest';
import { loadStarterCrew } from '../../../src/data/cwn.ts';
import { OperatorSchema } from '../../../src/data/schemas/cwn/operator.ts';
import { recruitStarterCrew } from '../../../src/game/cwn/starter-crew.ts';
import { newWastesWorld } from '../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../src/rules/rng.ts';
import { ctx, operator } from './wastes/helpers.ts';

const recruit = (roster: ReturnType<typeof operator>[] = []) =>
  recruitStarterCrew(ctx.data, ctx.rules, loadStarterCrew(), roster);

it('builds four legal operators with distinct roles and enough ammunition for the stock rig', () => {
  const { roster, crew } = recruit();
  expect(crew).toEqual(roster.map((o) => o.id));
  expect(roster.map((o) => o.skills)).toMatchObject([
    { shoot: 1, notice: 0 },
    { drive: 1, fix: 1 },
    { heal: 1 },
    { program: 1, fix: 1 },
  ]);
  expect(roster.every((o) => !o.magic && o.hp === o.maxHp)).toBe(true);
  expect(newWastesWorld(ctx, roster, createRng('starters')).stash.bullets).toBe(150);
});

it('keeps each starter role in the data and off the operator', () => {
  expect(loadStarterCrew().map((s) => s.role)).toEqual([
    'rifle specialist',
    'driver',
    'medic',
    'hacker',
  ]);
  const { roster } = recruit();
  for (const o of roster) {
    expect(o).not.toHaveProperty('role');
    expect(OperatorSchema.parse(o)).toStrictEqual(o);
  }
});

it('reuses starters without overwriting an existing roster entry', () => {
  const original = operator('starter-mara');
  const added = recruit([original]);
  expect(added.roster[0]).toBe(original);
  expect(added.crew[0]).toBe('starter-mara-2');
  expect(recruit(added.roster)).toEqual(added);
});

it('reports invalid starter builds through character creation validation', () => {
  const starters = loadStarterCrew().map((starter) => ({
    ...starter,
    freeSkill: 'unknown-skill',
  }));
  expect(() => recruitStarterCrew(ctx.data, ctx.rules, starters, [])).toThrow('Starter Mara Vale');
});
