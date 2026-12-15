import { describe, expect, it } from 'vitest';
import { loadStarterCrew } from '../../../src/data/cwn.ts';
import type { Operator } from '../../../src/data/schemas/cwn/index.ts';
import { migrateOperator, operatorsToText, parseOperators } from '../../../src/game/cwn/roster.ts';
import { recruitStarterCrew } from '../../../src/game/cwn/starter-crew.ts';
import { sell } from '../../../src/game/cwn/wastes/market.ts';
import { parseWastesWorld, wastesWorldText } from '../../../src/game/cwn/wastes/save.ts';
import { stickSlots } from '../../../src/game/cwn/wastes/storage.ts';
import { newWastesWorld } from '../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../src/rules/rng.ts';
import { nth } from './combat/helpers.ts';
import { operator } from './wastes/helpers.ts';
import { townCtx } from './wastes/town.ts';

const stick = { kind: 'gear' as const, id: 'memory-stick', quantity: 1 };
const deck = { kind: 'deck' as const, id: 'scrap-deck', quantity: 1 };
const hacker = (patch: Partial<Operator> = {}) =>
  operator('h', { edges: ['hacker', 'on-target'], inventory: [deck], ...patch });
/** The operator as version 10 saved them. */
const old = (o: Operator) => ({ ...o, version: 10 });
const roster = (o: unknown) => parseOperators(operatorsToText([o as Operator]));

describe('migrateOperator to version 11', () => {
  it('gives a Hacker without a memory stick one', () => {
    expect(roster(old(hacker()))).toEqual({
      operators: [hacker({ inventory: [deck, stick] })],
      errors: [],
    });
  });

  it('leaves a Hacker who has sticks with those', () => {
    const two = hacker({ inventory: [{ ...stick, quantity: 2 }, deck] });
    expect(roster(old(two)).operators).toEqual([two]);
  });

  it('gives operators without the Edge nothing, even with a deck', () => {
    const o = operator('a', { inventory: [deck] });
    expect(roster(old(o)).operators).toEqual([o]);
  });

  it('gives one only once: a stick sold afterwards stays sold', () => {
    const w = newWastesWorld(townCtx, [hacker()], createRng('sticks'));
    const save = JSON.parse(wastesWorldText(w));
    save.crew = save.crew.map(old);
    const loaded = parseWastesWorld(JSON.stringify(save));
    if (!loaded) throw new Error('the old world didn’t load');
    expect(nth(loaded.crew, 0).inventory).toEqual([deck, stick]);
    loaded.position = { col: 3, row: 1 };
    expect(sell(townCtx, loaded, 'h', 'gear', stick.id, 'scrap')).toBeNull();
    const again = parseWastesWorld(wastesWorldText(loaded));
    expect(again?.crew[0]?.inventory).toEqual([deck]);
  });

  it('reaches a starter Hacker the roster already holds', () => {
    const starters = loadStarterCrew();
    const recruit = (from: Operator[]) =>
      recruitStarterCrew(townCtx.data, townCtx.rules, starters, from);
    const fresh = recruit([]).roster;
    const saved = fresh.map((o) =>
      old({ ...o, inventory: o.inventory.filter((i) => i.id !== stick.id) }),
    );
    const { operators } = parseOperators(operatorsToText(saved as unknown as Operator[]));
    const again = recruit(operators).roster;
    expect(again).toHaveLength(fresh.length);
    expect(again.filter((o) => stickSlots(o) > 0).map((o) => o.name)).toEqual(['Jin Park']);
  });

  it('leaves unreadable gear for the schema to refuse', () => {
    const raw = { version: 10, edges: ['hacker'], inventory: 'none' };
    expect(migrateOperator(raw)).toEqual({ ...raw, version: 11 });
    expect(roster({ ...old(hacker()), inventory: [null] })).toMatchObject({
      operators: [],
      errors: ['operator 1 couldn’t be read'],
    });
  });
});
