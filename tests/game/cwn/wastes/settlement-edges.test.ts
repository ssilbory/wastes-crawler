import { describe, expect, it } from 'vitest';
import type { Operator } from '../../../../src/data/schemas/cwn/index.ts';
import { battle } from '../combat/helpers.ts';
import { operatorCombatant } from '../../../../src/game/cwn/combat/setup.ts';
import { hurt } from '../../../../src/game/cwn/combat/attack.ts';
import { bringBackCrew } from '../../../../src/game/cwn/wastes/aftermath.ts';
import { therapy, treatFrailty } from '../../../../src/game/cwn/wastes/clinic.ts';
import { install, removeCyber, sellImplant } from '../../../../src/game/cwn/wastes/doc.ts';
import { buy, sell, stockHere, worth } from '../../../../src/game/cwn/wastes/market.ts';
import { crewSide } from '../../../../src/game/cwn/wastes/road-fight.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { nth } from '../combat/helpers.ts';
import { operator } from './helpers.ts';
import { townCtx } from './town.ts';

const broke = (ops: Operator[] = [operator('a'), operator('b')], ctx: WastesContext = townCtx) => {
  const w = newWastesWorld(ctx, ops, createRng('t'));
  w.position = { col: 3, row: 1 };
  return w;
};

describe('settlements, when the crew is broke or many', () => {
  it('turns away a crew that can’t pay', () => {
    const w = broke([
      operator('a', { cyber: [{ id: 'skinmod', complication: null }], alienation: 3 }),
      operator('b'),
    ]);
    w.frail = [{ id: 'a', tried: false }];
    const g = nth(stockHere(townCtx, w), 0);
    const no = /^that's \d+ scrap, and the rig holds 0$/;
    expect(buy(townCtx, w, g.kind, g.id, 'a', 'scrap')).toMatch(no);
    expect(install(townCtx, w, createRng('x'), 'a', 'cranial-jack', false, [], 'scrap')).toMatch(
      no,
    );
    expect(removeCyber(townCtx, w, createRng('x'), 'a', 'skinmod', 'scrap')).toMatch(no);
    expect(treatFrailty(townCtx, w, createRng('x'), 'a', 'scrap')).toMatch(no);
    expect(therapy(townCtx, w, createRng('x'), 'a', 'scrap')).toMatch(no);
    expect(removeCyber(townCtx, w, createRng('x'), 'z', 'skinmod', 'scrap')).toBe(
      'they have no such system',
    );
    expect(worth(townCtx, 'weapon', 'unarmed-attack')).toBe(0);
  });

  it('touches only the one operator in a crew of several', () => {
    const w = broke();
    w.stash.scrap = 100000;
    const g = nth(stockHere(townCtx, w), 0);
    buy(townCtx, w, g.kind, g.id, 'b', 'scrap');
    sell(townCtx, w, 'b', 'weapon', 'rifle', 'scrap');
    install(townCtx, w, scriptedRng([6, 6]), 'b', 'skinmod', false, [], 'scrap');
    expect(nth(w.crew, 1).cyber).toHaveLength(1);
    expect(nth(w.crew, 0).cyber).toHaveLength(0);
    w.frail = [
      { id: 'a', tried: false },
      { id: 'b', tried: false },
    ];
    treatFrailty(townCtx, w, scriptedRng([1, 1]), 'b', 'scrap');
    expect(w.frail).toEqual([
      { id: 'a', tried: false },
      { id: 'b', tried: true },
    ]);
    treatFrailty(townCtx, w, scriptedRng([6, 6]), 'a', 'scrap');
    expect(w.frail).toEqual([{ id: 'b', tried: true }]);
    w.crew = w.crew.map((o) => (o.id === 'b' ? { ...o, alienation: 9 } : o));
    therapy(townCtx, w, createRng('x'), 'b', 'scrap');
    expect(w.crew.map((o) => o.alienation)).toEqual([0, 8]);
    w.stash.implants = [{ id: 'skinmod' }];
    expect(sellImplant(townCtx, w, 'skinmod', 'scrap')).toBeNull();
  });

  it('only sells cyber off the shelf', () => {
    const bare: WastesContext = {
      ...townCtx,
      content: {
        ...townCtx.content,
        maps: townCtx.content.maps.map((m) => ({
          ...m,
          sites: m.sites.map((s) =>
            s.services.doc
              ? { ...s, services: { ...s.services, doc: { ...s.services.doc, cyberStock: 0 } } }
              : s,
          ),
        })),
      },
    };
    const w = broke(undefined, bare);
    expect(install(bare, w, createRng('x'), 'a', 'skinmod', false, [], 'scrap')).toBe(
      'that isn’t on the shelf',
    );
  });
});

describe('Frailty in a fight (CWN 2.5.1)', () => {
  it('keeps the hit points of crew who get away from a fight', () => {
    const w = broke();
    const side = crewSide(townCtx, w, 'close', true);
    const driver = side.find((c) => c.driving) as (typeof side)[number];
    driver.status = 'fled';
    driver.hp = 4;
    bringBackCrew(w, battle(side), createRng('x'));
    expect(w.crew.find((c) => c.id === driver.id)?.hp).toBe(4);
  });

  it('leaves the stash’s bullets alone when no operator fought', () => {
    const w = broke();
    w.stash.bullets = 37;
    const guard = {
      ...nth(crewSide(townCtx, w, 'close', false), 0),
      id: 'g',
      kind: 'npc' as const,
    };
    const crew = structuredClone(w.crew);
    bringBackCrew(w, battle([guard]), createRng('x'));
    expect([w.stash.bullets, w.crew]).toEqual([37, crew]);
  });

  it('kills the Frail when they drop again, and marks the stabilized Frail afterwards', () => {
    const w = broke();
    w.frail = [
      { id: 'a', tried: false },
      { id: 'gone', tried: false },
    ];
    const side = crewSide(townCtx, w, 'close', false);
    const [a, b] = [nth(side, 0), nth(side, 1)];
    expect([a.frail, b.frail]).toEqual([true, false]);
    const fight = battle([a, b]);
    hurt(fight, createRng('x'), a, 99, false);
    expect(a.status).toBe('dead');
    expect(fight.log.at(-1)).toBe('a, still Frail, is killed.');
    b.status = 'stable';
    bringBackCrew(w, fight, createRng('x'));
    expect(w.frail).toEqual([{ id: 'b', tried: false }]);
    expect(w.log.at(-1)).toBe('b is Frail.');
    expect(operatorCombatant(townCtx.data, townCtx.rules, nth(w.crew, 0), 'close').frail).toBe(
      false,
    );
  });
});
