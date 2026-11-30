import { describe, expect, it } from 'vitest';
import { emptyOperatorChoices } from '../../../src/game/cwn/choices.ts';
import { evaluateOperator } from '../../../src/game/cwn/evaluate.ts';
import { createOperator } from '../../../src/game/cwn/finalize.ts';
import { bestArmor, evaluateGear, shopItems } from '../../../src/game/cwn/gear.ts';
import { operatorNumbers } from '../../../src/game/cwn/numbers.ts';
import { operatorId, operatorsToText, parseOperators } from '../../../src/game/cwn/roster.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';
import { cwn, rules, soldier } from './fixture.ts';

describe('starting gear (CWN 1.7.5)', () => {
  const gear = (
    bought: { kind: 'armor' | 'weapon' | 'gear'; id: string; quantity: number }[],
    freeItem: { kind: 'armor' | 'weapon' | 'gear'; id: string } | null,
  ) => evaluateGear(cwn, { bought, freeItem });

  it('spends up to $500 and adds one item up to $1,000', () => {
    const out = gear([{ kind: 'gear', id: 'kit-medkit', quantity: 2 }], {
      kind: 'weapon',
      id: 'rifle',
    });
    expect(out).toEqual({
      status: { state: 'ok' },
      inventory: [
        { kind: 'gear', id: 'kit-medkit', quantity: 2 },
        { kind: 'weapon', id: 'rifle', quantity: 1 },
      ],
      cash: 300,
    });
    const twice = gear([{ kind: 'weapon', id: 'knife', quantity: 1 }], {
      kind: 'weapon',
      id: 'knife',
    });
    expect(twice.inventory).toEqual([{ kind: 'weapon', id: 'knife', quantity: 2 }]);
  });

  it('refuses unknown, fractional, restricted, and unaffordable buys', () => {
    expect(gear([{ kind: 'gear', id: 'nope', quantity: 1 }], null).status.state).toBe('error');
    expect(gear([{ kind: 'gear', id: 'kit-medkit', quantity: 0 }], null).status.state).toBe(
      'error',
    );
    expect(gear([{ kind: 'weapon', id: 'combat-rifle', quantity: 1 }], null).status).toMatchObject({
      message: expect.stringMatching(/Contact/),
    });
    expect(gear([{ kind: 'weapon', id: 'rifle', quantity: 1 }], null)).toMatchObject({
      status: { state: 'error' },
      cash: 0,
    });
  });

  it('waits for the free item and checks it', () => {
    expect(gear([], null)).toMatchObject({ status: { state: 'incomplete' }, cash: 500 });
    expect(gear([], { kind: 'gear', id: 'nope' }).status.state).toBe('error');
    expect(gear([], { kind: 'gear', id: 'smartphone-fashionable' }).status.state).toBe('error');
    expect(gear([], { kind: 'armor', id: 'light-armored-suit' }).status.state).toBe('error');
    expect(gear([], { kind: 'weapon', id: 'grenade-frag' }).status).toMatchObject({
      message: expect.stringMatching(/Contact/),
    });
  });

  it('lists priced items and picks the best armor worn', () => {
    expect(shopItems(cwn).some((i) => i.id === 'club')).toBe(false);
    const inv = [
      { kind: 'armor', id: 'street-leathers', quantity: 1 },
      { kind: 'armor', id: 'armored-clothing', quantity: 1 },
      { kind: 'armor', id: 'riot-shield', quantity: 1 },
    ] as const;
    expect(bestArmor(cwn, inv)).toBe('armored-clothing');
    expect(bestArmor(cwn, [])).toBeNull();
  });
});

describe('operator numbers (CWN 1.6.2, 1.7.2, 1.7.3, 3.3.1)', () => {
  const modifiers = { str: 1, dex: 1, con: 0, int: 0, wis: -1, cha: 0 };

  it('reads armor, saves, Trauma Target, and gear budgets', () => {
    const n = operatorNumbers(cwn, {
      level: 1,
      modifiers,
      edges: ['hard-to-kill', 'on-target'],
      foci: [
        { id: 'roamer', level: 1 },
        { id: 'drone-pilot', level: 1 },
      ],
      worn: 'plated-longcoat',
      cyber: { baseAc: null, traumaTarget: 0 },
    });
    expect(n).toEqual({
      attackBonus: 1,
      saves: { physical: 14, evasion: 14, mental: 15, luck: 15 },
      rangedAc: 18,
      meleeAc: 16,
      soak: 5,
      traumaTarget: 8,
      vehicleBudget: 5000,
      droneBudget: 1000,
    });
  });

  it('works unarmored, without budgets, and past the budget table', () => {
    const n = operatorNumbers(cwn, {
      level: 11,
      modifiers,
      edges: [],
      foci: [
        { id: 'ace-driver', level: 1 },
        { id: 'drone-pilot', level: 1 },
      ],
      worn: null,
      cyber: { baseAc: 22, traumaTarget: 2 },
    });
    expect(n).toMatchObject({
      rangedAc: 23,
      soak: 0,
      traumaTarget: 8,
      vehicleBudget: 0,
      droneBudget: 0,
    });
  });
});

describe('evaluateOperator and createOperator (CWN 1.0.0)', () => {
  it('finishes the fixture operator', () => {
    const e = evaluateOperator(cwn, rules, soldier());
    expect(e.complete).toBe(true);
    expect(e.skills).toEqual({ shoot: 0, exert: 0, notice: 1, stab: 0, drive: 0 });
    expect(e).toMatchObject({ cash: 210, worn: 'street-leathers', numbers: { attackBonus: 1 } });
    expect(e.asks).toEqual({
      'bg-free': ['shoot', 'stab', 'punch'],
      'edge-1-0': ['shoot', 'stab', 'punch'],
    });
  });

  it('checks the free skill and identity', () => {
    const step = (patch: Parameters<typeof soldier>[0], s: 'free-skill' | 'identity') =>
      evaluateOperator(cwn, rules, soldier(patch)).steps[s].state;
    expect(step({ freeSkill: null }, 'free-skill')).toBe('incomplete');
    expect(step({ freeSkill: 'cast' }, 'free-skill')).toBe('error');
    expect(step({ freeSkill: 'notice' }, 'free-skill')).toBe('error');
    expect(step({ freeSkill: 'shoot' }, 'free-skill')).toBe('ok');
    expect(step({ name: ' ' }, 'identity')).toBe('incomplete');
    expect(step({ name: 'x'.repeat(61) }, 'identity')).toBe('error');
    expect(step({ goal: 'x'.repeat(201) }, 'identity')).toBe('error');
  });

  it('has no numbers before the scores are known', () => {
    expect(evaluateOperator(cwn, rules, emptyOperatorChoices())).toMatchObject({
      complete: false,
      numbers: null,
    });
  });

  it('rolls hit points and builds a valid operator', () => {
    const made = createOperator(cwn, rules, soldier(), 'rook', scriptedRng([4]));
    expect(made).toMatchObject({
      operator: { id: 'rook', maxHp: 6, hp: 6, underdog: false, prodigy: null, cash: 210 },
    });
    const prodigy = createOperator(
      cwn,
      rules,
      soldier({ edges: ['prodigy', 'on-target'], prodigy: 'dex' }),
      'p',
      scriptedRng([1]),
    );
    expect(prodigy).toMatchObject({ operator: { prodigy: 'dex', scores: { dex: 18 }, maxHp: 1 } });
  });

  it('names the first unfinished or broken step', () => {
    expect(createOperator(cwn, rules, soldier({ name: '' }), 'x', scriptedRng([]))).toEqual({
      error: "identity isn't done",
    });
    expect(
      createOperator(cwn, rules, soldier({ freeSkill: 'cast' }), 'x', scriptedRng([])),
    ).toMatchObject({
      error: expect.stringMatching(/^free-skill: /),
    });
  });
});

describe('the operator roster', () => {
  const made = createOperator(cwn, rules, soldier(), 'rook', scriptedRng([4]));
  if (!('operator' in made)) throw new Error('fixture failed');

  it('round-trips through text', () => {
    expect(parseOperators(operatorsToText([made.operator]))).toEqual({
      operators: [made.operator],
      errors: [],
    });
  });

  it('reports what doesn’t load', () => {
    expect(parseOperators(null)).toEqual({ operators: [], errors: [] });
    expect(parseOperators('{').errors).toEqual(['the stored operators aren’t valid JSON']);
    expect(parseOperators('[]').errors).toEqual(['the stored operators aren’t a roster']);
    const text = JSON.stringify({
      kind: 'chrome-wastes-roster',
      operators: [made.operator, { id: 1 }],
    });
    expect(parseOperators(text)).toEqual({
      operators: [made.operator],
      errors: ['operator 2 couldn’t be read'],
    });
  });

  it('makes fresh ids from names', () => {
    expect(operatorId('Zoë Vance', [])).toBe('zoe-vance');
    expect(operatorId('Rook', ['rook', 'rook-2'])).toBe('rook-3');
    expect(operatorId('!!!', [])).toBe('operator');
  });
});
