import { describe, expect, it } from 'vitest';
import { loadStarterCrew } from '../../../src/data/cwn.ts';
import type { Operator } from '../../../src/data/schemas/cwn/index.ts';
import { whyNot } from '../../../src/game/cwn/combat/actions.ts';
import { evaluateOperator } from '../../../src/game/cwn/evaluate.ts';
import { createOperator } from '../../../src/game/cwn/finalize.ts';
import { recruitStarterCrew } from '../../../src/game/cwn/starter-crew.ts';
import { beginFight } from '../../../src/game/cwn/wastes/begin-fight.ts';
import { newWastesWorld } from '../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../src/rules/rng.ts';
import { nth } from './combat/helpers.ts';
import { cwn, rules, soldier } from './fixture.ts';
import { ctx } from './wastes/helpers.ts';

// A ready-made starter's issued weapon (Sam's call, docs/rules-adaptation.md, Chrome Wastes: The
// rig): outside the starting gear rules of vendor/cwn-srd/ 1.7.5, which still hold for everyone else.
const recruit = (magic: boolean) => recruitStarterCrew(cwn, rules, loadStarterCrew(), [], magic);
const arms = (o: Operator) => o.inventory.filter((i) => i.kind === 'weapon').map((i) => i.id);

describe('Mara’s combat rifle', () => {
  it('is hers in either game, in place of the rifle, with the rest of her gear as it was', () => {
    for (const magic of [false, true])
      expect(nth(recruit(magic).roster, 0)).toMatchObject({
        id: 'starter-mara',
        cash: 210,
        worn: 'street-leathers',
        inventory: [
          { kind: 'armor', id: 'street-leathers', quantity: 1 },
          { kind: 'gear', id: 'ammunition-per-round', quantity: 40 },
          { kind: 'weapon', id: 'combat-rifle', quantity: 1 },
        ],
      });
  });

  it('is the only one issued: the others carry what they did', () => {
    const all = [...recruit(false).roster, ...recruit(true).roster];
    expect(Object.fromEntries(all.map((o) => [o.id.replace('starter-', ''), arms(o)]))).toEqual({
      mara: ['combat-rifle'],
      ives: ['rifle'],
      nell: ['rifle'],
      jin: ['rifle'],
      bram: ['light-pistol', 'advanced-sword'],
      dagny: ['rifle'],
      sera: ['light-pistol'],
      odile: ['heavy-pistol'],
      ansel: ['light-pistol'],
    });
    expect(loadStarterCrew().filter((s) => s.issued)).toHaveLength(1);
  });

  it('is loaded in a new game’s first fight, and can pin', () => {
    const w = newWastesWorld(ctx, recruit(false).roster, createRng('issued'));
    const thugs = nth(ctx.content.maps, 0).encounters.findIndex(
      (e) => e.id === 'unaffiliated-street-thug',
    );
    w.encounter = { entry: thugs, count: 2, hostile: true, scouted: false, caught: false };
    const b = beginFight(ctx, w, createRng('fight'));
    const mara = nth(b.combatants, 0);
    expect(mara.id).toBe('starter-mara');
    expect(mara.spareRounds).toBeGreaterThan(30);
    const weapon = mara.weapons.findIndex((x) => x.name === 'Combat Rifle');
    expect(mara.weapons[weapon]).toMatchObject({ burst: true, magazine: 30, loaded: 30 });
    b.turn = 'party';
    const target = b.combatants.find((c) => c.side === 'enemy')?.id ?? '';
    expect(whyNot(b, { kind: 'pin', actor: mara.id, weapon, target })).toBeNull();
  });
});

describe('the starter data', () => {
  const mara = nth(loadStarterCrew(), 0);
  const free = { kind: 'weapon', id: 'rifle' };

  it('takes a free item or an issued weapon, not both or neither', () => {
    const { issued, ...bare } = mara;
    const one = 'a starter has a free item or an issued weapon, and not both';
    expect(() => loadStarterCrew([bare])).toThrow(one);
    expect(() => loadStarterCrew([{ ...mara, freeItem: free }])).toThrow(one);
    expect(loadStarterCrew([{ ...bare, freeItem: free }])).toHaveLength(1);
    expect(loadStarterCrew([{ ...bare, issued }])).toEqual([mara]);
  });

  it('issues only weapons there are', () => {
    expect(() => loadStarterCrew([{ ...mara, issued: 'ray-gun' }])).toThrow(
      'Starter Mara Vale: unknown weapon ray-gun',
    );
  });
});

describe('an operator made in the builder', () => {
  const made = (gear: ReturnType<typeof soldier>['gear'], issued?: string) =>
    createOperator(cwn, rules, soldier({ gear }), 'x', createRng('x'), issued);
  const rifle = { kind: 'weapon', id: 'combat-rifle' } as const;

  it('still can’t start with a combat rifle, free or bought', () => {
    expect(made({ bought: [], freeItem: rifle })).toEqual({
      error: 'gear: the free item can cost at most $1000',
    });
    const { freeItem } = soldier().gear;
    expect(made({ bought: [{ ...rifle, quantity: 1 }], freeItem })).toEqual({
      error: 'gear: Combat Rifle needs a Contact to buy',
    });
    expect(made({ bought: [], freeItem: null })).toEqual({ error: "gear isn't done" });
  });

  it('gets nothing from an issued weapon written into the choices', () => {
    const gear = { ...soldier().gear, issued: 'combat-rifle' };
    const e = evaluateOperator(cwn, rules, soldier({ gear }));
    expect(e.steps.gear.state).toBe('ok');
    expect(e.inventory.some((i) => i.id === 'combat-rifle')).toBe(false);
  });

  it('can’t have a free item besides an issued weapon', () => {
    expect(made(soldier().gear, 'combat-rifle')).toEqual({
      error: 'gear: an issued weapon takes the free item’s place',
    });
  });
});
