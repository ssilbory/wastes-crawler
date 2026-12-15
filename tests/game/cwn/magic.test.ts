import { describe, expect, it } from 'vitest';
import { loadMagicRules } from '../../../src/data/cwn.ts';
import { magicRulesProblems } from '../../../src/data/cwn-check.ts';
import { evaluateOperator } from '../../../src/game/cwn/evaluate.ts';
import {
  effortMaxOf,
  evaluateSpells,
  isMage,
  learnableSpells,
  mageKit,
  prepareSpells,
  preparedLimitOf,
} from '../../../src/game/cwn/magic.ts';
import { FOUR, mage, mageChoices } from './mage-fixture.ts';
import { nth } from './combat/helpers.ts';
import { cwn, rules, soldier } from './fixture.ts';

// vendor/cwn-srd/ 6.1.0 to 6.1.3; Sam's calls, docs/rules-adaptation.md, Chrome Wastes mages.

const zero = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };

describe('the shipped magic rules', () => {
  it('name only SRD spells, once each', () => {
    expect(magicRulesProblems(cwn, rules.magic)).toEqual([]);
    // The SRD's 17, and Sam's seven vehicle spells (8g).
    expect(loadMagicRules().spells).toHaveLength(24);
    const first = nth(rules.magic.spells, 0);
    const broken = {
      ...rules.magic,
      spells: [...rules.magic.spells, first, { ...first, id: 'fireball' }],
    };
    expect(magicRulesProblems(cwn, broken)).toEqual([
      'spells: arson is listed twice',
      'spells: unknown spell fireball',
    ]);
  });

  it('leave out the spells with nothing to do yet', () => {
    const ids = learnableSpells(cwn, rules).map((s) => s.id);
    expect(ids).toContain('blast');
    expect(ids).not.toContain('far-senses');
  });
});

describe('starting spells', () => {
  it('are four for a Spellcaster, and none for anyone else (6.1.3.1)', () => {
    expect(evaluateSpells(cwn, rules, { edges: ['ghost'], spells: [] }).state).toBe('ok');
    expect(evaluateSpells(cwn, rules, { edges: ['ghost'], spells: ['blast'] })).toMatchObject({
      message: 'only Spellcasters know spells',
    });
    const mageOf = (spells: string[]) =>
      evaluateSpells(cwn, rules, { edges: ['spellcaster'], spells });
    expect(mageOf(['blast']).state).toBe('incomplete');
    expect(mageOf(FOUR).state).toBe('ok');
    expect(mageOf(['far-senses'])).toMatchObject({ message: expect.stringMatching(/far-senses/) });
    expect(mageOf(['blast', 'blast'])).toMatchObject({ message: 'each spell once' });
    expect(mageOf([...FOUR, 'curse'])).toMatchObject({ message: '4 spells at most' });
  });

  it('are picked with the Edge, so the Edges step waits for them', () => {
    expect(evaluateOperator(cwn, rules, mageChoices([])).steps.edges.state).toBe('incomplete');
    expect(evaluateOperator(cwn, rules, mageChoices()).steps.edges.state).toBe('ok');
    expect(
      evaluateOperator(cwn, rules, soldier({ edges: ['hard-to-kill'] })).steps.edges.state,
    ).toBe('incomplete');
  });
});

describe('a mage', () => {
  it('knows its four and prepares what Cast-0 at level 1 allows', () => {
    const o = mage();
    expect(isMage(o)).toBe(true);
    expect(preparedLimitOf(o)).toBe(1);
    expect(o.prepared).toEqual(['blast']);
  });

  it('has Effort from Int or Wis and Cast, less its cyber (6.1.1, 6.1.2)', () => {
    const o = mage({ skills: { ...mage().skills, cast: 2 } });
    expect(effortMaxOf(cwn, o, { ...zero, wis: 1 }, rules.mods)).toBe(3);
    const chromed = {
      ...o,
      cyber: [
        { id: 'cranial-jack', complication: null },
        { id: 'nonesuch', complication: null },
      ],
    };
    expect(effortMaxOf(cwn, chromed, { ...zero, wis: 1 }, rules.mods)).toBe(1);
    expect(effortMaxOf(cwn, mage({ edges: ['ghost', 'on-target'] }), zero, rules.mods)).toBe(0);
  });

  it('prepares known spells up to the limit, once each (6.1.3.1)', () => {
    const o = mage({ level: 3 });
    expect(prepareSpells(o, ['stun', 'bless'])).toMatchObject({
      ok: true,
      operator: { prepared: ['stun', 'bless'] },
    });
    expect(prepareSpells(o, ['stun', 'bless', 'blast'])).toMatchObject({
      reason: 'Rook can prepare 2 spells at most',
    });
    expect(prepareSpells(o, ['curse'])).toMatchObject({ reason: "Rook hasn't learned curse" });
    expect(prepareSpells(o, ['stun', 'stun'])).toMatchObject({ reason: 'each spell once' });
    expect(prepareSpells(mage({ edges: ['ghost', 'on-target'] }), [])).toMatchObject({
      reason: "Rook isn't a Spellcaster",
    });
  });

  it('brings its prepared spells and full Effort to a fight', () => {
    const o = mage({ prepared: ['stun', 'far-senses'], skills: { cast: 0 } });
    const kit = mageKit(cwn, rules, o, { ...zero, dex: 1, con: 1 }, 1);
    expect(kit).toMatchObject({
      cast: 0,
      level: 1,
      con: 1,
      // Attack bonus 1, Dex 1, untrained Shoot -2.
      shootHit: 0,
      heal: 0,
      effort: 1,
      dayEffort: 1,
      dayCommitted: 0,
      castThisScene: [],
      disrupt: null,
    });
    // A spell without a use in the game drops out.
    expect(kit?.prepared.map((s) => s.id)).toEqual(['stun']);
    const trained = mageKit(
      cwn,
      rules,
      { ...o, skills: { ...o.skills, shoot: 1, heal: 2 } },
      zero,
      0,
    );
    expect(trained).toMatchObject({ shootHit: 1, heal: 2 });
    expect(mageKit(cwn, rules, mage({ edges: ['ghost', 'on-target'] }), zero, 0)).toBeNull();
    // A mage without even Cast-0 (an old save) counts it as 0.
    const unskilled = mage({ skills: {} });
    expect(mageKit(cwn, rules, unskilled, zero, 0)?.cast).toBe(0);
    expect(effortMaxOf(cwn, unskilled, zero, rules.mods)).toBe(1);
    expect(preparedLimitOf(unskilled)).toBe(1);
  });
});
