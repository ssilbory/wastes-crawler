import { describe, expect, it } from 'vitest';
import { grantChoices } from '../../../src/game/cwn/advance.ts';
import { evaluateBackground } from '../../../src/game/cwn/background.ts';
import { evaluateEdgesAndFoci } from '../../../src/game/cwn/edges-foci.ts';
import { evaluateOperator } from '../../../src/game/cwn/evaluate.ts';
import { createOperator } from '../../../src/game/cwn/finalize.ts';
import { grantOptions, pickableSkills } from '../../../src/game/cwn/skill-picks.ts';
import { parseWastesWorld, wastesWorldText } from '../../../src/game/cwn/wastes/save.ts';
import { newWastesWorld } from '../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../src/rules/rng.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';
import { cwn, rules, soldier } from './fixture.ts';
import { ctx, operator } from './wastes/helpers.ts';

// Sam's calls, docs/rules-adaptation.md, Chrome Wastes magic; vendor/cwn-srd/ 1.5.3, 6.1.0 to 6.3.0.
const scores = { str: 14, dex: 12, con: 11, int: 10, wis: 9, cha: 7 };
const run = (patch: Parameters<typeof soldier>[0]) =>
  evaluateEdgesAndFoci(cwn, soldier(patch), {}, scores);

describe('magic Edges at creation', () => {
  it('need magic switched on', () => {
    expect(run({ edges: ['spellcaster', 'ghost'] }).edges).toMatchObject({
      message: 'Spellcaster needs magic switched on',
    });
  });

  it('grant Cast or Summon with magic on, and nothing for the Graced (6.1.0, 6.2.0)', () => {
    const mage = run({ magic: true, edges: ['spellcaster', 'summoner'] });
    expect(mage.edges.state).toBe('ok');
    expect(mage.skills).toMatchObject({ cast: 0, summon: 0 });
    const graced = run({ magic: true, edges: ['graced', 'ghost'] });
    expect(graced.edges.state).toBe('ok');
    expect(graced.skills).not.toHaveProperty('cast');
  });

  it('keep the Graced from Spellcaster and Summoner (6.3.0)', () => {
    for (const other of ['spellcaster', 'summoner']) {
      expect(run({ magic: true, edges: ['graced', other] }).edges).toMatchObject({
        message: expect.stringMatching(/Graced/),
      });
    }
  });

  it('keep All Natural from any magic Edge (1.6.1)', () => {
    const out = run({
      magic: true,
      edges: ['spellcaster', 'ghost'],
      foci: ['all-natural'],
      allNatural: 'dex',
    });
    expect(out.foci).toMatchObject({ message: expect.stringMatching(/magic Edge/) });
    expect(
      run({ edges: ['ghost', 'on-target'], foci: ['all-natural'], allNatural: 'dex' }).foci.state,
    ).not.toBe('error');
  });

  it('open Cast and Summon to open skill picks, but never the free skill (1.7.4)', () => {
    expect(pickableSkills(cwn)).not.toContain('cast');
    expect(pickableSkills(cwn, true)).toEqual(expect.arrayContaining(['cast', 'summon']));
    expect(grantOptions(cwn, { kind: 'any-skill' }, true)).toContain('summon');
    expect(grantOptions(cwn, { kind: 'non-combat' })).not.toContain('cast');
    const educated = run({
      magic: true,
      edges: ['educated', 'ghost'],
      skillPicks: { 'edge-0-0': 'cast' },
    });
    expect(educated.skills).toMatchObject({ cast: 0 });
    const free = evaluateOperator(cwn, rules, soldier({ magic: true, freeSkill: 'cast' }));
    expect(free.steps['free-skill'].state).toBe('error');
  });

  it("lets a magic background's Any Skill roll land on Cast", () => {
    // The Bum's Growth table ends with Any Skill; two such rolls make Cast-1.
    const choice = {
      id: 'bum',
      mode: 'roll' as const,
      rolls: [
        { table: 'growth' as const, index: 5, allocation: null },
        { table: 'growth' as const, index: 5, allocation: null },
        { table: 'learning' as const, index: 1, allocation: null },
      ],
    };
    const picks = { 'bg-0': 'cast', 'bg-1': 'cast' };
    expect(evaluateBackground(cwn, choice, scores, picks).status).toMatchObject({
      message: expect.stringMatching(/cast/),
    });
    expect(evaluateBackground(cwn, choice, scores, picks, true).skills).toMatchObject({ cast: 1 });
  });

  it('gives advancement grants Cast and Summon only for magic operators', () => {
    expect(grantChoices(cwn, { kind: 'any-skill' })).not.toContain('cast');
    expect(grantChoices(cwn, { kind: 'any-skill' }, true)).toContain('cast');
  });

  it('saves the flag on the operator', () => {
    const made = createOperator(
      cwn,
      rules,
      soldier({
        magic: true,
        edges: ['spellcaster', 'on-target'],
        spells: ['blast', 'stun', 'bless', 'heal-injury'],
      }),
      'mage',
      scriptedRng([4]),
    );
    // Cast-0 at first level prepares one spell (6.1.3.1).
    expect('operator' in made && made.operator).toMatchObject({
      magic: true,
      skills: { cast: 0 },
      spells: ['blast', 'stun', 'bless', 'heal-injury'],
      prepared: ['blast'],
    });
  });
});

describe('the magic option at new game', () => {
  it("takes the world's preset, or the player's choice", () => {
    expect(ctx.content.magicByDefault).toBe(false);
    expect(newWastesWorld(ctx, [operator('a')], createRng('m')).magic).toBe(false);
    expect(newWastesWorld(ctx, [operator('a')], createRng('m'), true).magic).toBe(true);
  });

  it('takes magic operators only with magic on', () => {
    const mage = operator('m', { magic: true });
    expect(() => newWastesWorld(ctx, [operator('a'), mage], createRng('m'))).toThrow(
      /needs a game with magic on/,
    );
    expect(newWastesWorld(ctx, [mage], createRng('m'), true).crew[0]?.magic).toBe(true);
  });

  it('loads saves from before magic with it off', () => {
    const w = newWastesWorld(ctx, [operator('a')], createRng('m'));
    const old = JSON.parse(wastesWorldText(w)) as Record<string, unknown>;
    delete old.magic;
    expect(parseWastesWorld(JSON.stringify(old))?.magic).toBe(false);
  });
});
