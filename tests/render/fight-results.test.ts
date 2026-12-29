import { describe, expect, it } from 'vitest';
import { castMagic } from '../../src/game/combat/spells.ts';
import type { CasterState } from '../../src/game/combat/types.ts';
import { payment, reportSpell, type Report } from '../../src/game/combat/reports.ts';
import { fightResults, impactText } from '../../src/render/fight-results.ts';
import { standardBattle, who } from '../game/combat/helpers.ts';
import { scriptedRng } from '../helpers/scripted-rng.ts';

describe('resolved magic and turned blows', () => {
  it('keeps a successful save beside actual HP lost even if the next turn changes HP', () => {
    const b = standardBattle([['skilled-veteran']]);
    const caster = who(b, 'Fizzwick');
    const foe = who(b, 'foe-0-0');
    foe.hp = 20;
    b.rng = scriptedRng([6, 19, 19]);
    castMagic(b, caster, 'the-coruscating-coffin', foe.id, undefined);
    expect(foe.hp).toBe(17);
    foe.hp = 9;
    const reports = fightResults(b, b.reports as Report[]);
    expect(reports[0]?.summary).toContain('Saved · −3 HP');
    expect(reports[0]?.cost).toBe('1 spell slot · 1 Effort');
    expect(reports[0]?.lines[0]?.tone).toBe('harm');
  });
  it('reports the final save only, after rerolls', () => {
    const b = standardBattle([['skilled-veteran']]);
    const caster = who(b, 'Fizzwick');
    const foe = who(b, 'foe-0-0');
    foe.hp = 20;
    b.rng = scriptedRng([2, 7, 16, 3]);
    castMagic(b, caster, 'the-coruscating-coffin', foe.id, undefined);
    expect(b.reports?.[0]?.impacts).toEqual([{ id: foe.id, hp: -7, tags: [] }]);
  });
  it('lists every confirmed change and counts saves separately from HP', () => {
    const b = standardBattle([['thug-or-militia', 'thug-or-militia']]);
    const first = who(b, 'foe-0-0'),
      second = who(b, 'foe-0-1'),
      ally = who(b, 'Snag');
    ally.hp = 2;
    reportSpell(
      b,
      ally,
      'Test',
      () => [],
      () => true,
      (check) => {
        first.status = 'asleep';
        check(second, 'physical');
        second.hp -= 1;
        ally.wardRounds += 1;
        ally.hp += 3;
      },
    );
    const view = fightResults(b, b.reports as Report[]);
    expect(view[0]?.summary).toBe('1 warded · 1 healed · 1 asleep · 1 saved · 1 hurt');
    expect(view[0]?.lines[0]?.text).toBe('Snag · Warded · +3 HP');
    expect(view[0]?.lines[1]?.text).toContain('[1-1] · Asleep');
    expect(view[0]?.lines[2]?.text).toContain('[1-2] · Saved · −1 HP');
  });
  it('does not infer a result for an unchanged target or track unlogged simulation turns', () => {
    const b = standardBattle([['thug-or-militia']]);
    const caster = who(b, 'Fizzwick');
    reportSpell(
      b,
      caster,
      'Test',
      () => [],
      () => false,
      () => {},
    );
    expect(b.reports).toEqual([]);
    b.reports = null;
    castMagic(b, caster, 'the-wind-of-the-final-repose', undefined, 0);
    expect(who(b, 'foe-0-0').status).toBe('asleep');
    expect(b.reports).toBeNull();
    expect(
      fightResults(b, [
        {
          source: 'gone',
          title: 'Attack',
          impacts: [{ id: 'absent', tags: ['turned'], hp: 0 }],
          cost: [],
        },
      ])[0]?.summary,
    ).toBe('Fighter · Blow turned');
    expect(impactText({ id: caster.id, hp: 0, tags: ['ward'] })).toBe('Blocked by ward');
  });
  it('separates points, Effort and strain from HP, and hides enemy pools', () => {
    const b = standardBattle([['thug-or-militia']]);
    const caster = who(b, 'Fizzwick');
    const pool = caster.caster as CasterState;
    pool.pointsLeft = 3;
    caster.strain = { strain: 0, max: 10, broken: false };
    const spent = payment(caster, pool);
    pool.pointsLeft = 2;
    expect(spent()).toEqual(['1 spell point']);
    pool.pointsLeft = 1;
    pool.effortUsed++;
    caster.strain.strain = 1;
    expect(spent()).toEqual(['2 spell points', '1 Effort', '1 System Strain']);
    pool.spellsLeft = 2;
    const withReaction = payment(caster, pool);
    pool.spellsLeft = 0;
    expect(withReaction()).toEqual(['2 spell slots']);
    expect(payment(who(b, 'foe-0-0'), pool)()).toEqual([]);
    caster.strain = null;
    expect(payment(caster, pool)()).toEqual([]);
  });
});
