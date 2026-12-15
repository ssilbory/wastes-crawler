import { describe, expect, it } from 'vitest';
import { magicRulesProblems } from '../../../src/data/cwn-check.ts';
import { evaluateOperator } from '../../../src/game/cwn/evaluate.ts';
import {
  artSkillBonus,
  artState,
  buyArt,
  buyableArts,
  hasArt,
  litArts,
  setDarkArts,
} from '../../../src/game/cwn/graced.ts';
import { operatorSheet } from '../../../src/game/cwn/sheet.ts';
import { createOperator } from '../../../src/game/cwn/finalize.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';
import { cwn, rules, soldier } from './fixture.ts';
import { graced, gracedChoices, mage } from './mage-fixture.ts';

// vendor/cwn-srd/ 6.3.0 to 6.3.2; Sam's calls, Chrome Wastes Graced.
const jack = { id: 'cranial-jack', complication: null };
const strain2 = { id: 'enhanced-reflexes-i', complication: null };

describe('the shipped arts', () => {
  it('are SRD arts, with real cyber, played upgrades, and real skills', () => {
    expect(magicRulesProblems(cwn, rules.magic)).toEqual([]);
    const broken = {
      ...rules.magic,
      arts: [
        { id: 'laser-eyes' },
        { id: 'alacrity-basic', as: 'nonesuch' },
        { id: 'alacrity-sublime', upgradeOf: 'alacrity-improved' },
      ],
      artSkills: ['juggle'],
    };
    expect(magicRulesProblems(cwn, broken)).toEqual([
      'arts: unknown art laser-eyes',
      'arts/alacrity-basic: unknown cyber nonesuch',
      "arts/alacrity-sublime: upgrades alacrity-improved, which isn't played",
      'artSkills: unknown skill juggle',
    ]);
    expect(buyableArts(cwn, rules).map((a) => a.id)).not.toContain('hundred-faces');
  });
});

describe('art points', () => {
  it('come from the levels, less a point or the Strain for each cyber system (6.3.2)', () => {
    const o = graced(['brazen-thews'], { level: 4, cyber: [jack, strain2] });
    expect(artState(cwn, o, rules.mods)).toMatchObject({
      earned: 6,
      penalty: 3,
      points: 3,
      spent: 1,
    });
    // Unknown arts cost nothing; unknown cyber still costs a point.
    const odd = graced(['nonesuch'], { cyber: [{ id: 'nonesuch', complication: null }] });
    expect(artState(cwn, odd, rules.mods)).toMatchObject({ penalty: 1, spent: 0 });
  });

  it('darken the newest arts while the player hasn’t picked which', () => {
    const o = graced(['brazen-thews', 'faultless-grace'], { cyber: [jack] });
    expect(artState(cwn, o, rules.mods)).toMatchObject({
      lit: ['brazen-thews'],
      dark: ['faultless-grace'],
      forced: ['faultless-grace'],
    });
    const picked = { ...o, darkArts: ['brazen-thews'] };
    expect(artState(cwn, picked, rules.mods)).toMatchObject({
      lit: ['faultless-grace'],
      forced: [],
    });
    expect(litArts(cwn, mage({ arts: ['brazen-thews'] }), rules.mods)).toEqual([]);
    expect(artState(cwn, graced([], { cyber: [strain2, strain2] }), rules.mods)).toMatchObject({
      points: -2,
      lit: [],
    });
  });
});

describe('buying arts (6.3.1)', () => {
  it('takes free points, once each, for the Graced only', () => {
    const o = graced([], { level: 2 });
    expect(buyArt(cwn, rules, mage(), 'brazen-thews')).toEqual({
      ok: false,
      reason: "Rook isn't Graced",
    });
    expect(buyArt(cwn, rules, o, 'hundred-faces')).toEqual({
      ok: false,
      reason: "that art can't be bought",
    });
    const r = buyArt(cwn, rules, o, 'skin-of-steel');
    if (!r.ok) throw new Error(r.reason);
    expect(r.operator.arts).toEqual(['skin-of-steel']);
    expect(buyArt(cwn, rules, r.operator, 'skin-of-steel')).toEqual({
      ok: false,
      reason: 'Rook already has it',
    });
    expect(buyArt(cwn, rules, r.operator, 'occult-pavis')).toEqual({
      ok: false,
      reason: 'that costs 2 art points; Rook has 1',
    });
  });

  it('upgrades Alacrity for the difference, never down', () => {
    const o = graced(['alacrity-basic'], { level: 2, darkArts: ['alacrity-basic'] });
    const r = buyArt(cwn, rules, o, 'alacrity-improved');
    if (!r.ok) throw new Error(r.reason);
    expect(r.operator).toMatchObject({ arts: ['alacrity-improved'], darkArts: [] });
    expect(buyArt(cwn, rules, r.operator, 'alacrity-basic')).toEqual({
      ok: false,
      reason: 'Rook has a better one',
    });
    const far = graced(['alacrity-basic'], { level: 4 });
    const up = buyArt(cwn, rules, far, 'alacrity-sublime');
    expect(up.ok && up.operator.arts).toEqual(['alacrity-sublime']);
  });

  it('gives Arcane Skill a rolled skill held at level-0 or better', () => {
    const o = graced([], { level: 1 });
    const why = (s: string | null) => {
      const r = buyArt(cwn, rules, o, 'arcane-skill', s);
      return r.ok ? r.operator.artSkill : r.reason;
    };
    expect(why(null)).toBe('pick a skill for Arcane Skill');
    expect(why('shoot')).toBe("Arcane Skill can't take shoot");
    expect(why('heal')).toBe('Arcane Skill needs heal at level-0 or better');
    expect(why('notice')).toBe('notice');
    const r = buyArt(cwn, rules, o, 'brazen-thews');
    expect(r.ok && r.operator.artSkill).toBeNull();
  });
});

describe('dark arts (6.3.2; Sam’s call)', () => {
  it('are the player’s pick, so long as the lit ones fit', () => {
    const o = graced(['brazen-thews', 'faultless-grace'], { cyber: [jack] });
    expect(setDarkArts(cwn, o, ['nonesuch'], rules.mods)).toEqual({
      ok: false,
      reason: "Rook doesn't have that art",
    });
    expect(setDarkArts(cwn, o, [], rules.mods)).toEqual({
      ok: false,
      reason: 'those arts need 2 art points; Rook has 1',
    });
    const r = setDarkArts(cwn, o, ['brazen-thews'], rules.mods);
    expect(r.ok && r.operator.darkArts).toEqual(['brazen-thews']);
  });
});

describe('arts on the sheet', () => {
  it('raise modifiers to +3 at most, and Skin of Steel sets AC and Trauma Target', () => {
    const plain = operatorSheet(cwn, rules, graced());
    const o = graced(['brazen-thews', 'skin-of-steel'], { level: 5 });
    const s = operatorSheet(cwn, rules, o);
    expect(s.modifiers.str).toBe(plain.modifiers.str + 1);
    expect(s.numbers.meleeAc).toBe(18 + s.modifiers.dex);
    expect(s.numbers.traumaTarget).toBe(plain.numbers.traumaTarget + 2);
    const strong = operatorSheet(cwn, rules, {
      ...o,
      scores: { ...o.scores, str: 18 },
      modifierBonuses: { str: 1 },
    });
    expect(strong.modifiers.str).toBe(3);
    expect(s.arts?.lit).toEqual(['brazen-thews', 'skin-of-steel']);
    expect(operatorSheet(cwn, rules, mage()).arts).toBeNull();
  });

  it('tell whether an art is at work, and Arcane Skill’s bonus', () => {
    const o = graced(['arcane-skill'], { artSkill: 'notice' });
    expect(hasArt(cwn, o, 'arcane-skill', rules.mods)).toBe(true);
    expect(artSkillBonus(cwn, o, 'notice', rules.mods)).toBe(1);
    expect(artSkillBonus(cwn, o, 'fix', rules.mods)).toBe(0);
    expect(artSkillBonus(cwn, { ...o, darkArts: ['arcane-skill'] }, 'notice', rules.mods)).toBe(0);
  });
});

describe('arts at creation (6.3.1)', () => {
  const edges = (choices: Parameters<typeof evaluateOperator>[2]) =>
    evaluateOperator(cwn, rules, choices).steps.edges;

  it('are for the Graced alone', () => {
    expect(edges(soldier({ arts: ['brazen-thews'] }))).toEqual({
      state: 'error',
      message: 'only the Graced have arts',
    });
    expect(edges(soldier({ artSkill: 'fix' })).state).toBe('error');
    expect(edges(soldier()).state).toBe('ok');
  });

  it('cost the first level’s 2 points less the cyber, may be saved, and are each bought once', () => {
    expect(edges(gracedChoices()).state).toBe('ok');
    expect(edges(gracedChoices(['skin-of-steel'])).state).toBe('ok');
    const err = (arts: string[], skill: string | null = null) => {
      const s = edges(gracedChoices(arts, skill));
      return s.state === 'error' ? s.message : s.state;
    };
    expect(err(['hundred-faces'])).toBe("hundred-faces isn't an art the Graced can buy");
    expect(err(['spiritbane', 'spiritbane'])).toBe('each art once');
    expect(err(['alacrity-basic', 'alacrity-improved'])).toBe('one Alacrity art at most');
    expect(err(['alacrity-improved'])).toBe('those arts cost 3 art points of 2');
    expect(err(['spiritbane'], 'fix')).toBe('Arcane Skill isn’t bought');
    expect(err(['arcane-skill'])).toBe('pick a skill for Arcane Skill');
    expect(err(['arcane-skill'], 'drive')).toBe('ok');
    const wired = soldier({
      magic: true,
      edges: ['graced', 'wired'],
      cyber: ['enhanced-reflexes-i'],
      arts: ['spiritbane'],
    });
    const s = edges(wired);
    expect(s.state === 'error' && s.message).toBe('those arts cost 1 art points of 0');
  });

  it('are on the sheet from the start: Vigor in the hit points too', () => {
    const e = evaluateOperator(cwn, rules, gracedChoices(['inexhaustible-vigor', 'skin-of-steel']));
    const plain = evaluateOperator(cwn, rules, gracedChoices());
    expect(e.modifiers?.con).toBe((plain.modifiers?.con ?? 0) + 1);
    expect(e.numbers?.rangedAc).toBe(16 + (e.modifiers?.dex ?? 0));
    const made = createOperator(
      cwn,
      rules,
      gracedChoices(['arcane-skill'], 'notice'),
      'g',
      scriptedRng([4]),
    );
    expect('operator' in made && made.operator).toMatchObject({
      arts: ['arcane-skill'],
      artSkill: 'notice',
      darkArts: [],
    });
  });
});
