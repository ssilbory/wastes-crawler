import { describe, expect, it } from 'vitest';
import { magicRulesProblems } from '../../../src/data/cwn-check.ts';
import type { SpiritDesign } from '../../../src/data/schemas/cwn/index.ts';
import {
  designProblem,
  dropDesign,
  formProblem,
  isSummoner,
  saveDesign,
  summonEffortMaxOf,
  summonKit,
} from '../../../src/game/cwn/summoning.ts';
import { cwn, rules } from './fixture.ts';
import { mage, summoner } from './mage-fixture.ts';

// vendor/cwn-srd/ 6.2.1 to 6.2.8; Sam's calls, Chrome Wastes summoners.
const zero = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
const design = (patch: Partial<SpiritDesign> = {}): SpiritDesign => ({
  id: 'fire',
  name: 'Fire',
  form: 'physical-form-i',
  powers: ['violent-will'],
  ...patch,
});

describe('the shipped spirit powers', () => {
  it('are SRD powers, and what they build on is played too', () => {
    expect(magicRulesProblems(cwn, rules.magic)).toEqual([]);
    const broken = {
      ...rules.magic,
      spiritPowers: [
        { id: 'laser-eyes', physical: false, needs: null },
        { id: 'spirit-of-war', physical: true, needs: 'mighty-form' },
      ],
    };
    expect(magicRulesProblems(cwn, broken)).toEqual([
      'spiritPowers: unknown power laser-eyes',
      "spiritPowers/spirit-of-war: needs mighty-form, which isn't played",
    ]);
  });
});

describe('a summoner', () => {
  it('has Summoner Effort from Con or Cha and Summon, less cyber; others none', () => {
    const o = summoner();
    expect(isSummoner(o)).toBe(true);
    expect(summonEffortMaxOf(cwn, o, { ...zero, cha: 2 }, rules.mods)).toBe(2);
    expect(summonEffortMaxOf(cwn, summoner({ skills: {} }), zero, rules.mods)).toBe(1);
    expect(summonEffortMaxOf(cwn, mage(), zero, rules.mods)).toBe(0);
    const chromed = summoner({
      skills: { summon: 3 },
      cyber: [
        { id: 'cranial-jack', complication: null },
        { id: 'nonesuch', complication: null },
      ],
    });
    expect(summonEffortMaxOf(cwn, chromed, zero, rules.mods)).toBe(1);
    expect(summonKit(cwn, mage(), zero, rules.mods)).toBeNull();
    expect(summonKit(cwn, o, zero, rules.mods)).toMatchObject({
      summon: 0,
      level: 1,
      designs: [],
      dayEffort: 1,
      effort: 1,
      dayCommitted: 0,
      immediate: 0,
      hitDice: 0,
    });
  });

  it('designs spirits within the rules (6.2.3.1, 6.2.8)', () => {
    expect(designProblem(cwn, rules, design())).toBeNull();
    expect(designProblem(cwn, rules, design({ form: 'cloud' }))).toBe('unknown form cloud');
    expect(designProblem(cwn, rules, design({ name: ' ' }))).toBe('name its nature');
    expect(designProblem(cwn, rules, design({ powers: ['curse', 'curse'] }))).toBe(
      'each power once',
    );
    expect(designProblem(cwn, rules, design({ powers: ['skilled'] }))).toBe(
      "skilled isn't a power the game plays",
    );
    expect(designProblem(cwn, rules, design({ form: 'spirit-form-i' }))).toBe(
      'violent-will needs a Physical Form',
    );
    expect(designProblem(cwn, rules, design({ powers: ['spirit-of-war'] }))).toBe(
      'spirit-of-war needs violent-will',
    );
  });

  it('keeps, replaces, and forgets designs', () => {
    const o = summoner();
    const saved = saveDesign(cwn, rules, o, design());
    if (!saved.ok) throw new Error(saved.reason);
    expect(saved.operator.designs).toEqual([design()]);
    const two = saveDesign(cwn, rules, saved.operator, design({ id: 'ash', name: 'Ash' }));
    if (!two.ok) throw new Error(two.reason);
    const renamed = saveDesign(cwn, rules, two.operator, design({ name: 'Blaze' }));
    expect(renamed).toMatchObject({
      ok: true,
      operator: { designs: [{ name: 'Blaze' }, { name: 'Ash' }] },
    });
    expect(saveDesign(cwn, rules, o, design({ name: '' }))).toMatchObject({
      reason: 'name its nature',
    });
    expect(saveDesign(cwn, rules, mage(), design())).toMatchObject({
      reason: "Rook isn't a Summoner",
    });
    expect(dropDesign(saved.operator, 'fire').designs).toEqual([]);
  });

  it('summons Form II from the 5th level (6.2.3.1 step 3)', () => {
    const big = design({ form: 'physical-form-ii' });
    expect(formProblem(cwn, summoner(), big)).toBe('Physical Form II needs level 5');
    expect(formProblem(cwn, summoner({ level: 5 }), big)).toBeNull();
  });
});
