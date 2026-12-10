import { describe, expect, it } from 'vitest';
import type { WastesContent, WastesEncounter } from '../../../../src/data/schemas/cwn/index.ts';
import { BULLETS } from '../../../../src/game/cwn/combat/setup.ts';
import {
  roadGangs,
  roadSkirmishBattle,
  roadSkirmishChase,
  roadSkirmishWorld,
  type RoadFoes,
} from '../../../../src/game/cwn/wastes/road-skirmish.ts';
import { rigStats, rigTank, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { nth } from '../combat/helpers.ts';
import { operator, tiny, tinyCtx } from './helpers.ts';

// A road skirmish (Sam's calls, 2026-11-29): the crew's own rig against foe vehicles.
const bike = { model: 'motorcycle', fittings: [], weapons: [], crew: 1 };
const line = (patch: Partial<WastesEncounter>): WastesEncounter => ({
  kind: 'npc',
  id: 'gang-member',
  count: 1,
  ride: bike,
  weight: 1,
  bullets: null,
  scrap: null,
  fuel: null,
  ...patch,
});
const map = nth(tiny.maps, 0);
const content: WastesContent = {
  ...tiny,
  maps: [
    {
      ...map,
      encounters: [
        ...map.encounters,
        line({}),
        line({ count: 3 }),
        line({ ride: { model: 'car', fittings: [], weapons: ['rifle'], crew: 2 } }),
        line({ kind: 'machine', id: 'feral-roach' }),
      ],
    },
    nth(tiny.maps, 1),
  ],
};
const ctx: WastesContext = { ...tinyCtx, content };
const design = { model: 'car', fittings: [], weapons: [] };
const bikers: RoadFoes = { kind: 'npc', id: 'gang-member', ride: bike, count: 2 };
const gunCar: RoadFoes = {
  kind: 'npc',
  id: 'gang-member',
  ride: { model: 'car', fittings: [], weapons: ['rifle'], crew: 2 },
  count: 1,
};

describe('road gangs', () => {
  it('takes each foe and ride once from the tables, people and creatures only', () => {
    expect(roadGangs(ctx)).toEqual([
      { label: 'Gang Member in a Motorcycle', foes: { ...bikers, count: 1 } },
      { label: 'Gang Member in a Car with guns', foes: gunCar },
    ]);
  });
});

describe('the crew in their own rig', () => {
  it('rides at full health in the rig they built, sharing their bullets', () => {
    const b = operator('b');
    const a = operator('a', {
      hp: 1,
      inventory: [...b.inventory, { kind: 'gear', id: BULLETS, quantity: 30 }],
    });
    const w = roadSkirmishWorld(ctx, [a, b], design, createRng('r'));
    expect(w.crew.map((o) => [o.id, o.hp === o.maxHp])).toEqual([
      ['a', true],
      ['b', true],
    ]);
    const rounds = [a, b]
      .flatMap((o) => o.inventory)
      .filter((i) => i.kind === 'gear' && i.id === BULLETS)
      .reduce((s, i) => s + i.quantity, 0);
    expect(rounds).toBeGreaterThanOrEqual(30);
    expect(w.stash.bullets).toBe(rounds);
    expect(w.rig.design).toEqual(design);
    expect(w.rig).toMatchObject({ mods: [], factory: [] });
    expect(w.rig.hp).toBe(rigStats(ctx, w).hp);
    expect(w.rig.fuel).toBeLessThanOrEqual(rigTank(ctx, w));
  });
});

describe('the road fight', () => {
  it('numbers every group’s vehicles and riders apart', () => {
    const w = roadSkirmishWorld(ctx, [operator('a')], design, createRng('r'));
    const b = roadSkirmishBattle(ctx, w, [bikers, gunCar], 'far', createRng('f'));
    const foes = b.combatants.filter((c) => c.side === 'enemy');
    expect(foes.map((c) => [c.id, c.aboard])).toEqual([
      ['ride-0', null],
      ['gang-member-0', 'ride-0'],
      ['ride-1', null],
      ['gang-member-1', 'ride-1'],
      ['ride-2', null],
      ['gang-member-2', 'ride-2'],
      ['gang-member-3', 'ride-2'],
    ]);
    expect(foes.map((c) => c.name).filter((n) => /\d$/.test(n) && n.includes(' '))).toContain(
      'Car 3',
    );
    expect(b.combatants.find((c) => c.id === 'rig')).toMatchObject({ band: 'far' });
  });
});

describe('the chase (2.6.2)', () => {
  it('leaves everyone behind on a fast pace', () => {
    const w = roadSkirmishWorld(ctx, [operator('a')], design, createRng('r'));
    const r = roadSkirmishChase(ctx, w, [bikers, gunCar], scriptedRng([6, 6, 1, 1, 1, 1, 1, 1]));
    expect(r.caught).toEqual([]);
    expect(r.result.rolls).toHaveLength(3);
    expect(r.result.driver).toBe('a');
  });

  it('runs with an untrained driver too', () => {
    const w = roadSkirmishWorld(ctx, [operator('a', { skills: {} })], design, createRng('r'));
    const r = roadSkirmishChase(ctx, w, [bikers], scriptedRng([6, 6, 1, 1, 1, 1]));
    expect(r.caught).toEqual([]);
  });

  it('keeps those who caught up, group by group', () => {
    const w = roadSkirmishWorld(ctx, [operator('a')], design, createRng('r'));
    const r = roadSkirmishChase(ctx, w, [bikers, gunCar], scriptedRng([4, 4, 6, 6, 1, 1, 6, 6]));
    expect(r.caught).toEqual([{ ...bikers, count: 1 }, gunCar]);
  });
});
