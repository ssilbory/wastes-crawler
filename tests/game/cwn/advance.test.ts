import { describe, expect, it } from 'vitest';
import type { Operator } from '../../../src/data/schemas/cwn/index.ts';
import {
  boostAttribute,
  gainXp,
  grantChoices,
  raiseSkill,
  takeEdge,
  takeFocus,
  type Result,
} from '../../../src/game/cwn/advance.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';
import { cwn, rules } from './fixture.ts';
import { operator } from './wastes/helpers.ts';

const ok = (r: Result): Operator => {
  if (!r.ok) throw new Error(r.reason);
  return r.operator;
};

describe('levelling (CWN 2.7.1)', () => {
  it('takes every level the experience reaches, with hit points, points, and picks', () => {
    const o = operator('a');
    const up = gainXp(cwn, rules, o, 18, scriptedRng([6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6, 6]));
    expect(up).toMatchObject({
      level: 5,
      xp: 18,
      skillPoints: 12,
      pendingFoci: 2,
      pendingEdges: 1,
    });
    expect(up.maxHp).toBeGreaterThan(o.maxHp);
    expect(up.hp - o.hp).toBe(up.maxHp - o.maxHp);
    expect(gainXp(cwn, rules, o, 1, scriptedRng([]))).toMatchObject({ level: 1, xp: 1 });
    const top = gainXp(cwn, rules, { ...o, level: 10, xp: 93 }, 50, scriptedRng([]));
    expect(top.level).toBe(10);
    const ed = gainXp(
      cwn,
      rules,
      { ...o, edges: ['educated', 'on-target'] },
      3,
      scriptedRng([6, 6]),
    );
    expect(ed.skillPoints).toBe(4);
  });

  it('spends points on skills in order, at their cost and level limits', () => {
    const o = { ...operator('a', { skills: {} }), skillPoints: 4 };
    const one = ok(raiseSkill(o, 'fix'));
    expect([one.skills.fix, one.skillPoints]).toEqual([0, 3]);
    const two = ok(raiseSkill(one, 'fix'));
    expect([two.skills.fix, two.skillPoints]).toEqual([1, 1]);
    expect(raiseSkill(two, 'fix')).toEqual({
      ok: false,
      reason: 'level-2 needs character level 3',
    });
    expect(raiseSkill({ ...two, level: 3 }, 'fix')).toEqual({
      ok: false,
      reason: 'that costs 3 skill points',
    });
    const credited = ok(raiseSkill({ ...two, level: 3, skillCredit: { fix: 2, heal: 1 } }, 'fix'));
    expect([credited.skills.fix, credited.skillPoints, credited.skillCredit]).toEqual([
      2,
      0,
      { heal: 1 },
    ]);
  });

  it('buys attribute boosts at rising cost, never past 18', () => {
    const o = { ...operator('a'), skillPoints: 3 };
    const one = ok(boostAttribute(o, 'str'));
    expect([one.scores.str, one.boosts, one.skillPoints]).toEqual([o.scores.str + 1, 1, 2]);
    const two = ok(boostAttribute(one, 'dex'));
    expect([two.boosts, two.skillPoints]).toEqual([2, 0]);
    expect(boostAttribute(two, 'dex')).toEqual({
      ok: false,
      reason: 'a boost number 3 needs character level 3',
    });
    expect(boostAttribute({ ...two, level: 3 }, 'dex')).toEqual({
      ok: false,
      reason: 'that costs 3 skill points',
    });
    expect(boostAttribute({ ...o, scores: { ...o.scores, wis: 18 } }, 'wis')).toEqual({
      ok: false,
      reason: 'that score is already 18',
    });
    expect(boostAttribute({ ...o, underdog: true }, 'wis').ok).toBe(false);
  });

  it('takes a new Focus with its bonus skill as three points, or a Focus’s second level', () => {
    const o = { ...operator('a', { skills: { notice: 0 }, foci: [] }), pendingFoci: 2 };
    expect(takeFocus(cwn, { ...o, pendingFoci: 0 }, 'alert', null)).toEqual({
      ok: false,
      reason: 'no Focus pick is due',
    });
    expect(takeFocus(cwn, o, 'nope', null)).toEqual({ ok: false, reason: 'no such Focus' });
    const alert = ok(takeFocus(cwn, o, 'alert', null));
    // Notice-0 plus three points: level-1 (2 points), 1 left as credit.
    expect([alert.skills.notice, alert.skillCredit, alert.pendingFoci]).toEqual([
      1,
      { notice: 1 },
      1,
    ]);
    const second = ok(takeFocus(cwn, alert, 'alert', null));
    expect(second.foci).toEqual([{ id: 'alert', level: 2 }]);
    expect(takeFocus(cwn, { ...second, pendingFoci: 1 }, 'alert', null)).toEqual({
      ok: false,
      reason: 'that Focus is maxed',
    });
    const fresh = ok(takeFocus(cwn, { ...o, skills: {} }, 'alert', null));
    expect([fresh.skills.notice, fresh.skillCredit]).toEqual([1, {}]);
    const maxed = ok(takeFocus(cwn, { ...o, skills: { notice: 4 } }, 'alert', null));
    expect(maxed.skillPoints).toBe(3);
    const over = ok(
      takeFocus(cwn, { ...o, skills: { notice: 3 }, skillCredit: { notice: 4 } }, 'alert', null),
    );
    expect([over.skills.notice, over.skillCredit, over.skillPoints]).toEqual([4, {}, 2]);
    const two = ok(
      takeFocus(
        cwn,
        {
          ...o,
          foci: [
            { id: 'alert', level: 1 },
            { id: 'healer', level: 1 },
          ],
        },
        'alert',
        null,
      ),
    );
    expect(two.foci).toEqual([
      { id: 'alert', level: 2 },
      { id: 'healer', level: 1 },
    ]);
    const credit = ok(takeFocus(cwn, { ...o, skills: { notice: 2 }, level: 9 }, 'alert', null));
    expect([credit.skills.notice, credit.skillCredit]).toEqual([2, { notice: 3 }]);
  });

  it('asks which skill an open bonus goes to', () => {
    const o = { ...operator('a', { foci: [] }), pendingFoci: 1 };
    expect(takeFocus(cwn, o, 'specialist', null)).toEqual({
      ok: false,
      reason: 'pick a skill for the bonus',
    });
    expect(takeFocus(cwn, o, 'specialist', 'fix').ok).toBe(true);
    expect(grantChoices(cwn, { kind: 'any-combat' })).toEqual(['punch', 'shoot', 'stab']);
    expect(grantChoices(cwn, { kind: 'non-combat' })).not.toContain('shoot');
    expect(grantChoices(cwn, { kind: 'any-skill' })).not.toContain('cast');
    expect(grantChoices(cwn, { kind: 'choice', skills: ['fix', 'drive'] })).toEqual([
      'fix',
      'drive',
    ]);
  });

  it('takes a third Edge at fifth level, its benefits retroactive', () => {
    const o = { ...operator('a'), level: 5, pendingEdges: 1 };
    expect(takeEdge(cwn, { ...o, pendingEdges: 0 }, 'educated', null)).toEqual({
      ok: false,
      reason: 'no Edge pick is due',
    });
    expect(takeEdge(cwn, o, 'spellcaster', null)).toEqual({
      ok: false,
      reason: 'that Edge can’t be taken now',
    });
    expect(takeEdge(cwn, o, 'on-target', null)).toEqual({
      ok: false,
      reason: 'they already have that Edge',
    });
    expect(takeEdge(cwn, { ...o, edges: ['a', 'b', 'c'] }, 'educated', null)).toEqual({
      ok: false,
      reason: 'three Edges at most',
    });
    const ed = ok(takeEdge(cwn, o, 'educated', 'fix'));
    expect([ed.edges.length, ed.skillPoints, ed.pendingEdges]).toEqual([3, 4, 0]);
    const tough = ok(takeEdge(cwn, { ...o, edges: ['on-target', 'alert'] }, 'hard-to-kill', null));
    expect(tough.maxHp - o.maxHp).toBe(10);
    const ghost = ok(takeEdge(cwn, o, 'ghost', null));
    expect(ghost.edges).toContain('ghost');
    const idol = ok(takeEdge(cwn, o, 'voice-of-the-people', null));
    expect(idol.foci).toContainEqual({ id: 'pop-idol', level: 2 });
    const has = ok(
      takeEdge(cwn, { ...o, foci: [{ id: 'pop-idol', level: 1 }] }, 'voice-of-the-people', null),
    );
    expect(has.foci).toEqual([{ id: 'pop-idol', level: 1 }]);
  });
});
