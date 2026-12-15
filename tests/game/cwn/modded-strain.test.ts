import { describe, expect, it } from 'vitest';
import { artState } from '../../../src/game/cwn/graced.ts';
import { effortMaxOf } from '../../../src/game/cwn/magic.ts';
import { implantStrains } from '../../../src/game/cwn/mod-effects.ts';
import { summonEffortMaxOf } from '../../../src/game/cwn/summoning.ts';
import { cwn, rules } from './fixture.ts';
import { graced, mage, summoner } from './mage-fixture.ts';

const zero = { str: 0, dex: 0, con: 0, int: 0, wis: 0, cha: 0 };
const reflexes = (days?: number) => ({
  id: 'enhanced-reflexes-i',
  complication: null,
  mods: [{ id: 'tailored-interface', ...(days ? { days } : {}) }],
});

describe('Tailored Interface on the magic numbers (CWN 3.6.6, 6.1.2, 6.2.2, 6.3.2)', () => {
  it('eases each implant’s Strain while it works', () => {
    const jack = { id: 'cranial-jack', complication: null };
    expect(
      implantStrains(cwn, rules.mods, [jack, reflexes(), reflexes(1), { id: 'nonesuch' }]),
    ).toEqual([0.25, 1, 2, 0]);
  });

  it('counts nothing for a system a week-unkept mod has stopped', () => {
    expect(implantStrains(cwn, rules.mods, [reflexes(7)])).toEqual([]);
    const m = mage({ skills: { ...mage().skills, cast: 3 } });
    expect(effortMaxOf(cwn, { ...m, cyber: [reflexes(7)] }, zero, rules.mods)).toBe(
      effortMaxOf(cwn, { ...m, cyber: [] }, zero, rules.mods),
    );
  });

  it('gives back the Effort and art points the eased Strain took', () => {
    const m = mage({ skills: { ...mage().skills, cast: 3 } });
    expect(effortMaxOf(cwn, { ...m, cyber: [reflexes()] }, zero, rules.mods)).toBe(2);
    expect(effortMaxOf(cwn, { ...m, cyber: [reflexes(1)] }, zero, rules.mods)).toBe(1);
    const s = summoner({ skills: { summon: 3 } });
    expect(summonEffortMaxOf(cwn, { ...s, cyber: [reflexes()] }, zero, rules.mods)).toBe(2);
    expect(summonEffortMaxOf(cwn, { ...s, cyber: [reflexes(1)] }, zero, rules.mods)).toBe(1);
    expect(artState(cwn, graced([], { cyber: [reflexes()] }), rules.mods).penalty).toBe(1);
    expect(artState(cwn, graced([], { cyber: [reflexes(1)] }), rules.mods).penalty).toBe(2);
  });
});
