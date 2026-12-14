import { describe, expect, it } from 'vitest';
import type { Operator } from '../../../src/data/schemas/cwn/index.ts';
import { evaluateOperator, evaluatePrograms } from '../../../src/game/cwn/evaluate.ts';
import { createOperator } from '../../../src/game/cwn/finalize.ts';
import { accessOf, deckOf, linkOf, loadPrograms, useDeck } from '../../../src/game/cwn/hacking.ts';
import { shopItems } from '../../../src/game/cwn/gear.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';
import { cwn, rules, soldier } from './fixture.ts';

const EIGHT = ['glitch', 'stun', 'unlock', 'blind', 'camera', 'door', 'turret', 'avatar'];
const hacker = (programs = EIGHT) =>
  soldier({
    edges: ['hacker', 'on-target'],
    skillPicks: { 'bg-free': 'shoot', 'edge-1-0': 'stab' },
    programs,
  });

describe('the Hacker Edge at creation (CWN 1.5.2)', () => {
  it('needs eight distinct, real programs, and only for a Hacker', () => {
    expect(evaluatePrograms(cwn, soldier())).toEqual({ state: 'ok' });
    expect(evaluatePrograms(cwn, soldier({ programs: ['stun'] }))).toEqual({
      state: 'error',
      message: 'only the Hacker Edge starts with programs',
    });
    expect(evaluatePrograms(cwn, hacker([]))).toEqual({ state: 'incomplete' });
    expect(evaluatePrograms(cwn, hacker(['nope']))).toEqual({
      state: 'error',
      message: 'unknown program nope',
    });
    expect(evaluatePrograms(cwn, hacker(['stun', 'stun']))).toEqual({
      state: 'error',
      message: 'each program once',
    });
    expect(evaluatePrograms(cwn, hacker([...EIGHT, 'lock']))).toEqual({
      state: 'error',
      message: '8 programs at most',
    });
    expect(evaluatePrograms(cwn, hacker())).toEqual({ state: 'ok' });
  });

  it('starts with a Cranial Jack, a scrap deck in use, and the programs loaded', () => {
    const made = createOperator(cwn, rules, hacker(), 'h', scriptedRng([4]));
    if (!('operator' in made)) throw new Error(made.error);
    const o = made.operator;
    expect(o.cyber).toEqual([{ id: 'cranial-jack', complication: null }]);
    expect(o.inventory).toContainEqual({ kind: 'deck', id: 'scrap-deck', quantity: 1 });
    expect(o.inventory).toContainEqual({ kind: 'gear', id: 'memory-stick', quantity: 1 });
    expect(o.deck).toBe('scrap-deck');
    expect(o.programs).toContainEqual({ id: 'stun', kind: 'verb', from: 'hacker' });
    expect(o.programs).toContainEqual({ id: 'camera', kind: 'subject', from: 'hacker' });
    expect(o.loaded).toEqual(EIGHT);
    expect(o.alienation).toBe(1);
  });

  it('gives Wired and Hacker the jack free of Wired’s budget', () => {
    const both = soldier({
      edges: ['hacker', 'wired'],
      skillPicks: { 'bg-free': 'shoot' },
      programs: EIGHT,
      cyber: ['cranial-jack'],
    });
    expect(evaluateOperator(cwn, rules, both).steps.cyber).toEqual({ state: 'ok' });
    const big = soldier({
      edges: ['hacker', 'wired'],
      skillPicks: { 'bg-free': 'shoot' },
      programs: EIGHT,
      cyber: ['dermal-armor-iii'],
    });
    expect(evaluateOperator(cwn, rules, big).steps.cyber).toEqual({ state: 'ok' });
  });

  it('sells decks at creation', () => {
    expect(shopItems(cwn).filter((s) => s.kind === 'deck')).toHaveLength(7);
  });
});

describe('an operator’s deck (CWN 3.7.0, 4.1.2, 4.1.3)', () => {
  const kit = (patch: Partial<Operator> = {}): Operator => {
    const made = createOperator(cwn, rules, hacker(), 'h', scriptedRng([4]));
    if (!('operator' in made)) throw new Error(made.error);
    return { ...made.operator, ...patch };
  };

  it('knows the deck in use, the link, and the Access', () => {
    const o = kit();
    expect(deckOf(cwn, o)?.id).toBe('scrap-deck');
    expect(linkOf(o)).toBe('cranial-jack');
    expect(accessOf(cwn, rules, o)).toBe(0 + 0 + 1);
    expect(deckOf(cwn, { ...o, inventory: [] })).toBeNull();
    expect(deckOf(cwn, { ...o, deck: null })).toBeNull();
    expect(accessOf(cwn, rules, { ...o, deck: null })).toBe(0);
    expect(
      linkOf({ ...o, cyber: [], inventory: [{ kind: 'gear', id: 'vr-crown-cheap', quantity: 1 }] }),
    ).toBe('vr-crown');
    expect(linkOf({ ...o, cyber: [] })).toBeNull();
    expect(
      deckOf(cwn, { ...o, deck: 'nope', inventory: [{ kind: 'deck', id: 'nope', quantity: 1 }] }),
    ).toBeNull();
    expect(accessOf(cwn, rules, { ...o, skills: {} })).toBe(1);
  });

  it('switches decks it carries, trimming what’s loaded to Memory', () => {
    const o = kit({ inventory: [...kit().inventory, { kind: 'deck', id: 'tanto', quantity: 1 }] });
    const r = useDeck(cwn, { ...o, loaded: [...EIGHT, 'x', 'y', 'z'] }, 'tanto');
    expect(r.ok && r.operator.loaded).toHaveLength(10);
    expect(useDeck(cwn, o, 'taifu')).toEqual({ ok: false, reason: 'they don’t carry that deck' });
    expect(useDeck(cwn, o, null)).toMatchObject({ ok: true, operator: { deck: null } });
  });

  it('loads owned programs up to Memory', () => {
    const o = kit();
    expect(loadPrograms(cwn, o, ['stun'])).toMatchObject({
      ok: true,
      operator: { loaded: ['stun'] },
    });
    expect(loadPrograms(cwn, o, ['stun', 'stun'])).toEqual({
      ok: false,
      reason: 'each program once',
    });
    expect(loadPrograms(cwn, o, ['kill'])).toEqual({
      ok: false,
      reason: 'they don’t own that program',
    });
    expect(loadPrograms(cwn, { ...o, deck: null }, [])).toEqual({
      ok: false,
      reason: 'they have no deck in use',
    });
    const many = {
      ...o,
      programs: [...o.programs, { id: 'kill', kind: 'verb' as const, from: 'bought' as const }],
    };
    expect(loadPrograms(cwn, many, [...EIGHT, 'kill'])).toEqual({
      ok: false,
      reason: 'the deck holds 8 programs',
    });
  });
});
