import { describe, expect, it } from 'vitest';
import { evaluateAttributes, unplacedArrayValues } from '../../../src/game/cwn/attributes.ts';
import { evaluateBackground, rollBackground } from '../../../src/game/cwn/background.ts';
import { applyGrant, grantOptions, needsPick } from '../../../src/game/cwn/skill-picks.ts';
import type { BackgroundChoice } from '../../../src/game/cwn/choices.ts';
import type { Allocation } from '../../../src/rules/cwn/creation.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';
import { cwn } from './fixture.ts';

const base = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };

describe('evaluateAttributes (CWN 1.1.1)', () => {
  it('takes rolled scores in order, with one made 14', () => {
    const out = evaluateAttributes({ kind: 'roll', rolled: [3, 8, 9, 10, 11, 12], swap: 'str' });
    expect(out).toMatchObject({ status: { state: 'ok' }, scores: { str: 14, dex: 8, cha: 12 } });
    expect(
      evaluateAttributes({ kind: 'roll', rolled: [3, 8, 9, 10, 11, 12], swap: null }).scores?.str,
    ).toBe(3);
  });

  it('rejects bad rolls and an array used wrongly', () => {
    expect(evaluateAttributes({ kind: 'roll', rolled: [3, 8], swap: null }).status.state).toBe(
      'error',
    );
    expect(
      evaluateAttributes({ kind: 'roll', rolled: [2, 8, 9, 10, 11, 12], swap: null }).status.state,
    ).toBe('error');
    const twice = { str: 14, dex: 14, con: 11, int: 10, wis: 9, cha: 7 };
    expect(evaluateAttributes({ kind: 'array', scores: twice }).status.state).toBe('error');
  });

  it('waits for a choice and for every array score', () => {
    expect(evaluateAttributes(null)).toEqual({ status: { state: 'incomplete' }, scores: null });
    expect(evaluateAttributes({ kind: 'array', scores: { str: 14 } }).status.state).toBe(
      'incomplete',
    );
  });

  it('lists the array values still to place', () => {
    expect(unplacedArrayValues({ str: 14, dex: 7, con: 99 })).toEqual([12, 11, 10, 9]);
  });
});

describe('skill grants (CWN 1.2.2)', () => {
  it('lists each kind of grant’s options', () => {
    expect(grantOptions(cwn, { kind: 'skill', skill: 'fix' })).toEqual(['fix']);
    expect(grantOptions(cwn, { kind: 'choice', skills: ['punch', 'stab'] })).toEqual([
      'punch',
      'stab',
    ]);
    expect(grantOptions(cwn, { kind: 'any-combat' })).toEqual(['shoot', 'stab', 'punch']);
    expect(grantOptions(cwn, { kind: 'any-skill' })).not.toContain('cast');
    expect(grantOptions(cwn, { kind: 'non-combat' })).not.toContain('shoot');
  });

  it('asks for a pick for open grants and for a named skill already level-1', () => {
    expect(needsPick({ kind: 'skill', skill: 'fix' }, {})).toBe(false);
    expect(needsPick({ kind: 'skill', skill: 'fix' }, { fix: 1 })).toBe(true);
    expect(needsPick({ kind: 'any-skill' }, {})).toBe(true);
  });

  it('applies grants, with replacements and refusals', () => {
    const fix = { kind: 'skill', skill: 'fix' } as const;
    expect(applyGrant(cwn, {}, fix, undefined)).toEqual({ skills: { fix: 0 } });
    expect(applyGrant(cwn, { fix: 1 }, fix, undefined)).toEqual({ error: { state: 'incomplete' } });
    expect(applyGrant(cwn, { fix: 1 }, fix, 'heal')).toEqual({ skills: { fix: 1, heal: 0 } });
    expect(applyGrant(cwn, { fix: 1 }, fix, 'fix')).toMatchObject({ error: { state: 'error' } });
    const combat = { kind: 'any-combat' } as const;
    expect(applyGrant(cwn, {}, combat, 'fix')).toMatchObject({ error: { state: 'error' } });
    // Every combat skill at level-1 opens the pick to any other skill.
    const maxed = { shoot: 1, stab: 1, punch: 1 };
    expect(applyGrant(cwn, maxed, combat, 'fix')).toEqual({ skills: { ...maxed, fix: 0 } });
  });
});

describe('evaluateBackground (CWN 1.3.1)', () => {
  it('waits for a choice and refuses an unknown background', () => {
    expect(evaluateBackground(cwn, null, base, {}).status.state).toBe('incomplete');
    const unknown = { id: 'nope', mode: 'pick', picks: [] } as const;
    expect(evaluateBackground(cwn, unknown, base, {}).status.state).toBe('error');
  });

  it('gives the free skill and two Learning picks', () => {
    const out = evaluateBackground(
      cwn,
      { id: 'technician', mode: 'pick', picks: [0, 1] },
      base,
      {},
    );
    expect(out).toMatchObject({ status: { state: 'ok' }, skills: { fix: 1, program: 0 } });
  });

  it('needs a pick for an open free skill and reports bad entries', () => {
    const soldier = { id: 'soldier', mode: 'pick', picks: [1] } as const;
    expect(evaluateBackground(cwn, soldier, base, {}).status.state).toBe('incomplete');
    expect(evaluateBackground(cwn, soldier, base, { 'bg-free': 'shoot' }).status.state).toBe(
      'incomplete',
    );
    const many = { id: 'soldier', mode: 'pick', picks: [1, 2, 3] } as const;
    expect(evaluateBackground(cwn, many, base, { 'bg-free': 'shoot' }).status.state).toBe('error');
    const bad = { id: 'soldier', mode: 'pick', picks: [9] } as const;
    expect(evaluateBackground(cwn, bad, base, { 'bg-free': 'shoot' }).status.state).toBe('error');
    const any = { id: 'soldier', mode: 'pick', picks: [7] } as const;
    expect(evaluateBackground(cwn, any, base, { 'bg-free': 'shoot' }).status).toMatchObject({
      message: expect.stringMatching(/rolled/),
    });
    // Technician Learning: Fix twice makes level-1, and a third Fix needs a replacement.
    const third = { id: 'technician', mode: 'pick', picks: [0, 0] } as const;
    expect(evaluateBackground(cwn, third, base, {}).status.state).toBe('incomplete');
  });

  it('applies rolled Growth bonuses with their allocation', () => {
    const roll = (allocation: Allocation | null): BackgroundChoice => ({
      id: 'laborer',
      mode: 'roll',
      rolls: [
        { table: 'growth', index: 1, allocation },
        { table: 'learning', index: 1, allocation: null },
        { table: 'learning', index: 3, allocation: null },
      ],
    });
    const ok = evaluateBackground(cwn, roll({ str: 2 }), base, {});
    expect(ok).toMatchObject({
      status: { state: 'ok' },
      scores: { str: 12 },
      skills: { exert: 0, work: 0, trade: 0 },
    });
    expect(evaluateBackground(cwn, roll(null), base, {}).status.state).toBe('incomplete');
    expect(evaluateBackground(cwn, roll({ str: 2 }), null, {}).status.state).toBe('incomplete');
    expect(evaluateBackground(cwn, roll({ int: 2 }), base, {}).status.state).toBe('error');
  });

  it('rolls three entries split between the tables', () => {
    expect(rollBackground(scriptedRng([6, 8, 1]), ['growth', 'learning', 'learning'])).toEqual([
      { table: 'growth', index: 5, allocation: null },
      { table: 'learning', index: 7, allocation: null },
      { table: 'learning', index: 0, allocation: null },
    ]);
    expect(() => rollBackground(scriptedRng([]), ['growth'])).toThrow(/3 rolls/);
  });
});
