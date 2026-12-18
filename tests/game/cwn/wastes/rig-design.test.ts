import { describe, expect, it } from 'vitest';
import {
  builtSeats,
  checkRig,
  chipIn,
  isStockDesign,
  rigBudget,
} from '../../../../src/game/cwn/wastes/rig-design.ts';
import {
  newWastesWorld,
  rigDaily,
  rigDesign,
  rigStats,
  rigTank,
} from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { nth } from '../combat/helpers.ts';
import { operator, tinyCtx } from './helpers.ts';

// Sam's calls (Chrome Wastes: The rig, 9c): a ground chassis on the budget, past it from the crew.
const crew = (cash = 100) => [operator('a', { cash }), operator('b', { cash })];
const car = { model: 'car', fittings: [], weapons: ['rifle'] };

describe('building the rig', () => {
  it('has the budget and every operator’s cash to spend', () => {
    expect(rigBudget(tinyCtx, crew(100))).toBe(40200);
  });

  it('checks the model, the fit, and the price', () => {
    expect(checkRig(tinyCtx, car, crew())).toMatchObject({ chipIn: 0, problem: null });
    expect(checkRig(tinyCtx, { ...car, model: 'tank' }, crew()).problem).toBe(
      "it can't be built on that",
    );
    const crammed = { ...car, weapons: ['rifle', 'rifle', 'rifle'] };
    expect(checkRig(tinyCtx, crammed, crew()).problem).not.toBeNull();
    const apc = { model: 'apc', fittings: [], weapons: [] };
    expect(checkRig(tinyCtx, apc, crew()).problem).toBe('that costs $60000; the crew has $40200');
    expect(checkRig(tinyCtx, apc, crew(20000))).toMatchObject({ chipIn: 20000, problem: null });
  });

  it('takes what’s past the budget from each operator in turn', () => {
    const paid = chipIn(crew(100), 150);
    expect(paid.map((o) => o.cash)).toEqual([0, 50]);
  });
});

describe('a game with a built rig', () => {
  it('starts with that rig, a full tank for it, and the crew’s money spent', () => {
    const apc = { model: 'apc', fittings: [], weapons: [] };
    const w = newWastesWorld(tinyCtx, crew(20000), createRng('r'), false, 'wastes', apc);
    expect(w.rig.design).toEqual(apc);
    expect(w.rig.mods).toEqual([]);
    expect(rigDesign(tinyCtx, w)).toEqual(apc);
    expect(w.rig.hp).toBe(rigStats(tinyCtx, w).hp);
    expect(w.rig.fuel).toBe(rigTank(tinyCtx, w));
    expect(rigDaily(tinyCtx, w)).toBe(rigDaily(tinyCtx));
    expect(w.crew.map((o) => o.cash)).toEqual([0, 20000]);
    expect(builtSeats(tinyCtx, car)).toBe(
      rigStats(tinyCtx, { ...w, rig: { ...w.rig, design: car } }).crew,
    );
  });

  it('refuses a rig the crew can’t build or the rig can’t carry', () => {
    const apc = { model: 'apc', fittings: [], weapons: [] };
    expect(() => newWastesWorld(tinyCtx, crew(), createRng('r'), false, 'wastes', apc)).toThrow(
      /costs \$60000/,
    );
    const many = Array.from({ length: 9 }, (_, i) => operator(`o${i}`));
    expect(() =>
      newWastesWorld(tinyCtx, many, createRng('r'), false, 'wastes', { ...car, model: 'car' }),
    ).toThrow(/the rig carries/);
  });

  it('builds past the budget with an unlimited one, the crew keeping its cash', () => {
    const apc = { model: 'apc', fittings: [], weapons: [] };
    expect(checkRig(tinyCtx, apc, crew(), true)).toMatchObject({ chipIn: 0, problem: null });
    expect(checkRig(tinyCtx, { ...apc, model: 'tank' }, crew(), true).problem).toBe(
      "it can't be built on that",
    );
    const crammed = { ...car, weapons: ['rifle', 'rifle', 'rifle'] };
    expect(checkRig(tinyCtx, crammed, crew(), true).problem).not.toBeNull();
    expect(() => newWastesWorld(tinyCtx, crew(), createRng('r'), false, 'wastes', apc)).toThrow(
      /costs \$60000/,
    );
    const w = newWastesWorld(tinyCtx, crew(), createRng('r'), false, 'wastes', apc, true);
    expect(w.rig.design).toEqual(apc);
    expect(w.crew.map((o) => o.cash)).toEqual(crew().map((o) => o.cash));
  });

  it('keeps the stock rig when none is built', () => {
    const w = newWastesWorld(tinyCtx, crew(), createRng('r'));
    expect(w.rig.design).toBeNull();
    expect(rigDesign(tinyCtx, w).model).toBe('truck');
    expect(w.rig).toMatchObject({
      mods: ['supplementary-tanks', 'extra-seating'],
      fuel: 30,
      spare: 30,
    });
    expect(nth(w.crew, 0).cash).toBe(100);
  });

  it('knows the stock rig as it stands, and nothing built from it', () => {
    const stock = rigDesign(tinyCtx);
    expect(isStockDesign(tinyCtx, stock)).toBe(true);
    expect(isStockDesign(tinyCtx, { ...stock, model: 'car' })).toBe(false);
    expect(isStockDesign(tinyCtx, { ...stock, fittings: stock.fittings.slice(1) })).toBe(false);
    expect(isStockDesign(tinyCtx, { ...stock, weapons: [] })).toBe(false);
    // Taking a fitting off and putting it back in the designer moves it to the end.
    const [first, ...rest] = stock.fittings as [string, ...string[]];
    expect(isStockDesign(tinyCtx, { ...stock, fittings: [...rest, first] })).toBe(true);
    expect(isStockDesign(tinyCtx, { ...stock, fittings: [...rest, rest[0] as string] })).toBe(
      false,
    );
  });
});
