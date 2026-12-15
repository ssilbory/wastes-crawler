import { describe, expect, it } from 'vitest';
import type { Operator } from '../../../../src/data/schemas/cwn/index.ts';
import {
  bedRest,
  therapy,
  treatCrewFrailty,
  treatFrailty,
} from '../../../../src/game/cwn/wastes/clinic.ts';
import {
  cyberShelf,
  install,
  installProblem,
  quote,
  removeCyber,
  sellImplant,
} from '../../../../src/game/cwn/wastes/doc.ts';
import { newWastesWorld } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { nth } from '../combat/helpers.ts';
import { operator } from './helpers.ts';
import { townCtx } from './town.ts';

const inTown = (ops: Operator[] = [operator('a')]) => {
  const w = newWastesWorld(townCtx, ops, createRng('t'));
  w.position = { col: 3, row: 1 };
  w.stash.scrap = 100000;
  return w;
};
const a = (w: ReturnType<typeof inTown>) => nth(w.crew, 0);

describe('a street doc’s surgery (CWN 3.6.1, 3.6.2)', () => {
  it('shelves the week’s cyber and quotes the system, the surgery, and the recovery', () => {
    const w = inTown();
    expect(cyberShelf(townCtx, w)).toHaveLength(80);
    expect(quote(townCtx, w, 'cranial-jack', false)).toEqual({
      price: 1500,
      fee: 750,
      difficulty: 8,
      days: 1,
    });
    expect(quote(townCtx, w, 'skinmod', true)).toEqual({
      price: 0,
      fee: 150,
      difficulty: 7,
      days: 0,
    });
    w.position = { col: 2, row: 1 };
    expect(cyberShelf(townCtx, w)).toEqual([]);
  });

  it('puts cyber in on a success, adding its Alienation, and the crew waits a day', () => {
    const w = inTown();
    expect(
      install(townCtx, w, scriptedRng([3, 3]), 'a', 'cranial-jack', false, [], 'scrap'),
    ).toBeNull();
    expect(a(w).cyber).toEqual([{ id: 'cranial-jack', complication: null }]);
    expect(a(w).alienation).toBe(1);
    expect(w.stash.scrap).toBe(100000 - 225);
    expect(w.day).toBe(2);
    expect(w.cyberCare['a:cranial-jack']).toEqual({ due: 31, malfunction: null });
    expect(w.log.slice(-2)).toEqual([
      'Doc puts Cranial Jack into a.',
      'Day 2. a is back on their feet.',
    ]);
  });

  it('leaves a complication on a near miss, and pulls the cyber back out, used, on a bad one', () => {
    const w = inTown();
    install(townCtx, w, scriptedRng([2, 2, 2]), 'a', 'cranial-jack', false, [], 'scrap');
    expect(a(w).cyber).toEqual([{ id: 'cranial-jack', complication: 'inefficient' }]);
    expect(w.log).toContain('Doc puts Cranial Jack into a, but it comes out inefficient.');
    const f = inTown();
    install(townCtx, f, scriptedRng([1, 1]), 'a', 'cranial-jack', false, [], 'scrap');
    expect(a(f)).toMatchObject({ cyber: [], hp: 2 });
    expect(f.stash.implants).toEqual([{ id: 'cranial-jack' }]);
    expect(f.day).toBe(2);
    // Carried, used cyber gets no +1 for being new.
    install(townCtx, f, scriptedRng([3, 3]), 'a', 'cranial-jack', true, [], 'scrap');
    expect(a(f).cyber).toEqual([{ id: 'cranial-jack', complication: null }]);
    expect(f.stash.implants).toEqual([]);
  });

  it('says what stands in the way', () => {
    const w = inTown([
      operator('a', { scores: { str: 14, dex: 12, con: 3, int: 10, wis: 9, cha: 7 } }),
    ]);
    const go = (id: string, carried = false, syndromes: string[] = []) =>
      install(townCtx, w, createRng('x'), 'a', id, carried, syndromes, 'scrap');
    expect(go('dermal-armor-iii')).toBe('3 System Strain is more than the 2 allowed');
    expect(go('skinmod', true)).toBe('the crew carries no such implant');
    expect(install(townCtx, w, createRng('x'), 'z', 'skinmod', false, [], 'scrap')).toBe(
      'no such operator',
    );
    expect(install(townCtx, w, createRng('x'), 'a', 'skinmod', false, [], 'credits')).toBe(
      'credits are no good out here',
    );
    const o = a(w);
    expect(
      installProblem(
        townCtx,
        w,
        { ...o, cyber: [{ id: 'skinmod', complication: null }] },
        'skinmod',
        [],
      ),
    ).toBe('Skinmod can only be installed once');
    const dim = { ...o, scores: { ...o.scores, con: 18, wis: 3 } };
    expect(installProblem(townCtx, w, dim, 'enhanced-reflexes-i', [])).toMatch(
      /Alienation is more than/,
    );
    expect(installProblem(townCtx, w, dim, 'enhanced-reflexes-i', ['distant'])).toBeNull();
    w.position = { col: 2, row: 1 };
    expect(go('skinmod')).toBe('there’s no street doc here');
  });

  it('takes cyber out, intact or ruined, and buys carried implants', () => {
    const w = inTown([
      operator('a', {
        cyber: [
          { id: 'skinmod', complication: null },
          { id: 'cranial-jack', complication: null },
        ],
      }),
    ]);
    expect(removeCyber(townCtx, w, createRng('x'), 'a', 'fleshmod', 'scrap')).toBe(
      'they have no such system',
    );
    expect(removeCyber(townCtx, w, scriptedRng([3, 3]), 'a', 'skinmod', 'scrap')).toBeNull();
    expect(a(w).cyber.map((c) => c.id)).toEqual(['cranial-jack']);
    expect(w.stash.implants).toEqual([{ id: 'skinmod' }]);
    expect(removeCyber(townCtx, w, scriptedRng([1, 1]), 'a', 'cranial-jack', 'scrap')).toBeNull();
    expect(w.stash.implants).toEqual([{ id: 'skinmod' }]);
    expect(w.log.at(-1)).toBe('Doc takes the Cranial Jack out of a, ruined.');
    expect(sellImplant(townCtx, w, 'fleshmod', 'scrap')).toBe('the crew carries no such implant');
    expect(sellImplant(townCtx, w, 'skinmod', 'bullets')).toBeNull();
    expect(w.stash.bullets).toBe(125);
    w.position = { col: 2, row: 1 };
    expect(sellImplant(townCtx, w, 'skinmod', 'scrap')).toBe('there’s no street doc here');
    expect(removeCyber(townCtx, w, createRng('x'), 'a', 'skinmod', 'scrap')).toBe(
      'there’s no street doc here',
    );
  });

  it('won’t operate with foes about', () => {
    const w = inTown();
    w.encounter = { entry: 0, count: 1, hostile: true, scouted: false, caught: false };
    expect(install(townCtx, w, createRng('x'), 'a', 'skinmod', false, [], 'scrap')).toBe(
      'deal with the encounter first',
    );
    expect(removeCyber(townCtx, w, createRng('x'), 'a', 'skinmod', 'scrap')).toBe(
      'deal with the encounter first',
    );
    expect(sellImplant(townCtx, w, 'skinmod', 'scrap')).toBe('deal with the encounter first');
    expect(treatFrailty(townCtx, w, createRng('x'), 'a', 'scrap')).toBe(
      'deal with the encounter first',
    );
    expect(bedRest(townCtx, w, createRng('x'))).toBe('deal with the encounter first');
    expect(therapy(townCtx, w, createRng('x'), 'a', 'scrap')).toBe('deal with the encounter first');
  });
});

describe('the clinic (CWN 2.5.1, 2.5.3, 3.6.8.1)', () => {
  it('gives the Frail one try at a cure, then bed rest', () => {
    const w = inTown([operator('a'), operator('b')]);
    expect(treatFrailty(townCtx, w, createRng('x'), 'a', 'scrap')).toBe('they aren’t Frail');
    w.frail = [
      { id: 'a', tried: false },
      { id: 'b', tried: false },
    ];
    expect(treatFrailty(townCtx, w, scriptedRng([6, 6]), 'a', 'scrap')).toBeNull();
    expect(w.frail).toEqual([{ id: 'b', tried: false }]);
    expect(treatFrailty(townCtx, w, scriptedRng([1, 1]), 'b', 'scrap')).toBeNull();
    expect(w.frail).toEqual([{ id: 'b', tried: true }]);
    expect(w.log.at(-1)).toBe("Doc can't cure b's Frailty.");
    expect(treatFrailty(townCtx, w, createRng('x'), 'b', 'scrap')).toBe(
      'a physician has had their one try: bed rest it is',
    );
    expect(bedRest(townCtx, w, createRng('x'))).toBeNull();
    expect([w.frail, w.day]).toEqual([[], 8]);
    expect(bedRest(townCtx, w, createRng('x'))).toBe('no one is Frail');
    w.position = { col: 2, row: 1 };
    w.frail = [{ id: 'b', tried: true }];
    expect(treatFrailty(townCtx, w, createRng('x'), 'b', 'scrap')).toBe(
      'there’s no street doc here',
    );
    expect(bedRest(townCtx, w, createRng('x'))).toBe('rest up in a settlement');
  });

  it('lets a Healer use the best two dice and a Cyberdoc use a cyberdoc kit', () => {
    const physician = (id: 'healer' | 'cyberdoc', kit: string) =>
      operator(id, {
        foci: [{ id, level: 1 }],
        skills: { heal: 0 },
        inventory: [{ kind: 'gear', id: kit, quantity: 1 }],
      });
    const w = inTown([
      operator('a'),
      operator('b'),
      physician('healer', 'kit-medkit'),
      physician('cyberdoc', 'kit-cyberdoc'),
    ]);
    const treat = (doc: string, patient: string, dice: number[]) =>
      treatCrewFrailty(townCtx, w, scriptedRng(dice), doc, patient);
    w.frail = [
      { id: 'a', tried: false },
      { id: 'b', tried: false },
    ];
    w.encounter = { entry: 0, count: 1, hostile: true, caught: false, scouted: false };
    expect(treat('healer', 'a', [])).toMatch(/deal with the encounter/);
    w.encounter = null;
    expect(treat('a', 'b', [])).toMatch(/needs a Healer or Cyberdoc/);
    expect(treat('healer', 'missing', [])).toBe('they aren’t Frail');
    expect(treat('healer', 'a', [1, 4, 6])).toBeNull();
    expect(w.frail).toEqual([{ id: 'b', tried: false }]);
    expect(treat('cyberdoc', 'b', [4, 4])).toBeNull();
    expect(w.frail).toEqual([{ id: 'b', tried: true }]);
    expect(w.steps).toBe(2);
    expect(w.stash.scrap).toBe(100000);
    expect(treat('healer', 'b', [])).toMatch(/one try/);
    expect(treatFrailty(townCtx, w, scriptedRng([]), 'b', 'scrap')).toMatch(/one try/);
    w.frail = [{ id: 'b', tried: false }];
    w.steps = townCtx.content.travel.stepsPerDay;
    expect(treat('healer', 'b', [])).toMatch(/day is spent/);
  });

  it('lets a medic with a medkit stand in for the doc at bed rest', () => {
    const noDoc = {
      ...townCtx,
      content: {
        ...townCtx.content,
        maps: townCtx.content.maps.map((m) => ({
          ...m,
          sites: m.sites.map((s) => ({ ...s, services: { ...s.services, doc: null } })),
        })),
      },
    };
    const w = newWastesWorld(noDoc, [operator('a'), operator('b')], createRng('t'));
    w.position = { col: 3, row: 1 };
    w.frail = [{ id: 'b', tried: false }];
    expect(bedRest(noDoc, w, createRng('x'))).toBe(
      'bed rest needs a doc, or a medic with a medkit',
    );
    const medic = nth(w.crew, 0);
    w.crew = [
      {
        ...medic,
        skills: { ...medic.skills, heal: 0 },
        inventory: [...medic.inventory, { kind: 'gear', id: 'kit-medkit', quantity: 1 }],
      },
      nth(w.crew, 1),
    ];
    expect(bedRest(noDoc, w, createRng('x'))).toBeNull();
    expect(w.frail).toEqual([]);
  });

  it('eases Alienation a point a week, never below what the cyber imposes', () => {
    const w = inTown([
      operator('a', { cyber: [{ id: 'cranial-jack', complication: null }], alienation: 3 }),
    ]);
    expect(therapy(townCtx, w, createRng('x'), 'z', 'scrap')).toBe('no such operator');
    expect(therapy(townCtx, w, createRng('x'), 'a', 'scrap')).toBeNull();
    expect([a(w).alienation, w.day]).toEqual([2, 8]);
    expect(w.stash.scrap).toBe(100000 - 300);
    therapy(townCtx, w, createRng('x'), 'a', 'scrap');
    expect(therapy(townCtx, w, createRng('x'), 'a', 'scrap')).toBe(
      'therapy can’t lower it further',
    );
    w.position = { col: 2, row: 1 };
    expect(therapy(townCtx, w, createRng('x'), 'a', 'scrap')).toBe('there’s no clinic here');
  });

  it('counts a working Tailored Interface in the Alienation floor', () => {
    const armor = (days?: number) => ({
      id: 'dermal-armor-ii',
      complication: null,
      mods: [{ id: 'tailored-interface', ...(days ? { days } : {}) }],
    });
    const w = inTown([operator('a', { cyber: [armor()], alienation: 2 })]);
    expect(therapy(townCtx, w, createRng('x'), 'a', 'scrap')).toBeNull();
    expect(a(w).alienation).toBe(1);
    const lapsed = inTown([operator('a', { cyber: [armor(1)], alienation: 2 })]);
    expect(therapy(townCtx, lapsed, createRng('x'), 'a', 'scrap')).toBe(
      'therapy can’t lower it further',
    );
  });
});
