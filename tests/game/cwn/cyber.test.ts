import { describe, expect, it } from 'vitest';
import {
  adjustedMaxHp,
  applyLowestModifier,
  cyberState,
  type InstalledCyber,
} from '../../../src/game/cwn/cyber.ts';
import { evaluateOperator, wiredCyberCost } from '../../../src/game/cwn/evaluate.ts';
import { createOperator } from '../../../src/game/cwn/finalize.ts';
import { migrateOperator } from '../../../src/game/cwn/roster.ts';
import { operatorSheet } from '../../../src/game/cwn/sheet.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';
import { cwn, rules, soldier } from './fixture.ts';

const scores = { str: 14, dex: 12, con: 11, int: 10, wis: 9, cha: 7 };
const fit = (...ids: string[]): InstalledCyber[] => ids.map((id) => ({ id, complication: null }));
const state = (ids: string[], syndromes: string[] = [], s = scores) =>
  cyberState(cwn, rules.cyber, fit(...ids), syndromes, s);

describe('cyberState (CWN 3.6.7, 3.6.8)', () => {
  it('is nothing without cyber', () => {
    expect(state([])).toMatchObject({
      strain: 0,
      strainMax: 11,
      alienation: 0,
      alienationMax: 9,
      baseAc: null,
      traumaTarget: 0,
      problems: [],
    });
  });

  it('adds Dermal Armor’s AC and Trauma Target, and trauma shielding on top', () => {
    expect(state(['dermal-armor-ii', 'dermal-armor-trauma-shielding'])).toMatchObject({
      baseAc: 18,
      traumaTarget: 2,
      ignoresFirstShock: true,
      strain: 3,
      alienation: 3,
      cost: 180000,
      problems: [],
    });
    expect(state(['dermal-armor-i', 'dermal-armor-iii']).baseAc).toBe(20);
    expect(state(['dermal-armor-trauma-shielding']).problems).toEqual([
      'Dermal Armor/Trauma Shielding needs another system first',
    ]);
  });

  it('halves eye mods with cybereyes', () => {
    expect(state(['cybereyes', 'eye-mod-zoom'])).toMatchObject({ strain: 0.5, alienation: 2 });
    expect(state(['eye-mod-zoom']).strain).toBe(0.5);
  });

  it('sets attributes, and counts Nerve cyber’s extra Alienation', () => {
    const out = state(['coordination-augment-i', 'muscle-fiber-replacement-ii']);
    expect(out.scores).toMatchObject({ dex: 14, str: 18 });
    expect(out.alienation).toBe(4 + 2);
  });

  it('checks requirements by system, score, or type', () => {
    expect(state(['titan-gun-system']).problems).toHaveLength(1);
    expect(state(['titan-gun-system', 'muscle-fiber-replacement-ii']).problems).toEqual([]);
    expect(state(['zombie-wires'], ['murderous']).problems).toHaveLength(1);
    expect(state(['zombie-wires', 'fleshmod'], ['murderous']).problems).toEqual([]);
  });

  it('gives a Full Body Conversion a Strain maximum of 20 and +6 Trauma Target', () => {
    expect(state(['full-body-conversion'])).toMatchObject({ strainMax: 20, traumaTarget: 6 });
  });

  it('lets Infrastructure Baseline ignore some Strain', () => {
    expect(
      state(['cybernetic-infrastructure-baseline', 'fleshmod'], [], { ...scores, con: 9 }).strain,
    ).toBe(0);
  });

  it('allows Redundant Systems more than once, at a rising Strain', () => {
    expect(state(['redundant-systems', 'redundant-systems']).strain).toBe(3);
    expect(state(['fleshmod', 'fleshmod']).problems).toEqual([
      'Fleshmod can only be installed once',
    ]);
  });

  it('reports unknown systems and syndromes, repeats, and syndromes without cyber', () => {
    expect(state(['nope']).problems).toEqual(['unknown cyber nope']);
    expect(state(['fleshmod'], ['nope']).problems).toEqual(['unknown chrome syndrome nope']);
    expect(state(['fleshmod'], ['cold', 'cold']).problems).toEqual(['Cold can only be taken once']);
    expect(state([], ['cold']).problems).toEqual(['chrome syndromes come with new cyber']);
  });

  it('refuses Strain past Constitution and Alienation past the maximum', () => {
    const heavy = state(
      [
        'dermal-armor-iii',
        'enhanced-reflexes-iii',
        'muscle-fiber-replacement-ii',
        'skull-citadel',
        'fleshmod',
      ],
      ['murderous', 'savage'],
    );
    expect(heavy.problems).toContain('12 System Strain is more than the 11 allowed');
    expect(state(['enhanced-reflexes-iii', 'coordination-augment-i']).problems).toEqual([
      '10 Alienation is more than the 9 allowed; take a chrome syndrome',
    ]);
    expect(
      state(['enhanced-reflexes-iii', 'coordination-augment-i'], ['distant']).problems,
    ).toEqual([]);
  });

  it('applies the syndromes that change the sheet', () => {
    const out = state(['fleshmod'], ['fearless', 'hypervigilant', 'stressed']);
    expect(out).toMatchObject({
      maxHpPercent: -20,
      strain: 2,
      lowestModifier: { change: -1, floor: -3 },
      alienationMax: 9 + 4 + 3 + 5,
    });
  });

  it('adds Strain for Inefficient and Uncooperative complications', () => {
    const out = (cyber: InstalledCyber[]) => cyberState(cwn, rules.cyber, cyber, [], scores).strain;
    expect(out([{ id: 'fleshmod', complication: 'inefficient' }])).toBe(1.5);
    expect(out([{ id: 'fleshmod', complication: 'uncooperative' }])).toBe(1);
    expect(
      out([
        { id: 'fleshmod', complication: 'uncooperative' },
        { id: 'holdout-cavity', complication: null },
      ]),
    ).toBe(3);
  });
});

describe('syndrome effects', () => {
  const mods = { str: 1, dex: 0, con: 0, int: 0, wis: 0, cha: -1 };

  it('lowers the lowest attribute’s modifier, to a floor', () => {
    expect(applyLowestModifier(mods, scores, null)).toBe(mods);
    expect(applyLowestModifier(mods, scores, { change: -1, floor: -3 }).cha).toBe(-2);
    const weakArms = { ...scores, str: 5 };
    expect(applyLowestModifier(mods, weakArms, { change: -1, floor: -3 }).str).toBe(0);
    expect(applyLowestModifier({ ...mods, cha: -3 }, scores, { change: -1, floor: -3 }).cha).toBe(
      -3,
    );
  });

  it('lowers maximum HP by a percentage, rounding the cut down', () => {
    expect(adjustedMaxHp(7, -20)).toBe(6);
    expect(adjustedMaxHp(1, -20)).toBe(1);
    expect(adjustedMaxHp(4, 0)).toBe(4);
  });
});

describe('Wired starting cyber (CWN 1.5.2)', () => {
  const wired = (patch: Parameters<typeof soldier>[0]) =>
    evaluateOperator(cwn, rules, soldier({ edges: ['wired', 'on-target'], ...patch }));

  it('is only for Wired operators', () => {
    expect(evaluateOperator(cwn, rules, soldier({ cyber: ['fleshmod'] })).steps.cyber.state).toBe(
      'error',
    );
    expect(evaluateOperator(cwn, rules, soldier()).steps.cyber.state).toBe('ok');
    expect(wired({}).steps.cyber.state).toBe('ok');
  });

  it('waits for the scores, and checks the budget and the systems', () => {
    expect(wired({ attributes: null, cyber: ['fleshmod'] }).steps.cyber.state).toBe('incomplete');
    expect(wired({ attributes: null }).steps.cyber.state).toBe('ok');
    expect(wired({ cyber: ['dermal-armor-iii', 'headcomm'] }).steps.cyber).toMatchObject({
      message: expect.stringMatching(/\$201000/),
    });
    expect(wired({ cyber: ['zombie-wires'] }).steps.cyber.state).toBe('error');
  });

  it('prices only the systems it knows', () => {
    const choices = soldier({
      edges: ['wired', 'on-target'],
      cyber: ['headcomm', 'no-such-system'],
    });
    expect(wiredCyberCost(cwn, rules, choices)).toBe(
      wiredCyberCost(cwn, rules, { ...choices, cyber: ['headcomm'] }),
    );
    expect(wiredCyberCost(cwn, rules, { ...choices, cyber: ['no-such-system'] }, 500)).toBe(500);
    expect(wired({ cyber: ['no-such-system'] }).steps.cyber).toMatchObject({
      message: 'unknown cyber no-such-system',
    });
  });

  it('puts the cyber on the sheet and in the saved operator', () => {
    const e = wired({
      cyber: ['dermal-armor-i', 'muscle-fiber-replacement-i'],
      syndromes: ['fearless'],
    });
    expect(e.steps.cyber.state).toBe('ok');
    expect(e).toMatchObject({
      scores: { str: 16 },
      baseScores: { str: 14 },
      numbers: { rangedAc: 16, traumaTarget: 7 },
    });
    const made = createOperator(
      cwn,
      rules,
      soldier({
        edges: ['wired', 'on-target'],
        cyber: ['dermal-armor-i', 'muscle-fiber-replacement-i'],
        syndromes: ['fearless'],
      }),
      'x',
      scriptedRng([6]),
    );
    if (!('operator' in made)) throw new Error(made.error);
    expect(made.operator).toMatchObject({
      scores: { str: 14 },
      cyber: [
        { id: 'dermal-armor-i', complication: null },
        { id: 'muscle-fiber-replacement-i', complication: null },
      ],
      syndromes: ['fearless'],
      alienation: 2,
      maxHp: 5,
    });
    const sheet = operatorSheet(cwn, rules, made.operator);
    expect(sheet).toMatchObject({
      scores: { str: 16 },
      modifiers: { str: 1 },
      numbers: { rangedAc: 16 },
    });
  });
});

describe('migrateOperator', () => {
  it('leaves current operators and non-objects alone', () => {
    expect(migrateOperator({ version: 10, id: 'a' })).toEqual({ version: 10, id: 'a' });
    expect(migrateOperator({ version: 9, id: 'a' })).toEqual({
      version: 10,
      id: 'a',
      arts: [],
      artSkill: null,
      darkArts: [],
    });
    expect(migrateOperator({ version: 8, id: 'a' })).toMatchObject({ version: 10, designs: [] });
    expect(migrateOperator({ version: 7, id: 'a' })).toEqual({
      version: 10,
      id: 'a',
      spells: [],
      prepared: [],
      designs: [],
      arts: [],
      artSkill: null,
      darkArts: [],
    });
    expect(migrateOperator({ version: 6, id: 'a' })).toEqual({
      version: 10,
      id: 'a',
      magic: false,
      spells: [],
      prepared: [],
      designs: [],
      arts: [],
      artSkill: null,
      darkArts: [],
    });
    expect(migrateOperator({ version: 5, id: 'a' })).toEqual({
      version: 10,
      magic: false,
      spells: [],
      prepared: [],
      designs: [],
      arts: [],
      artSkill: null,
      darkArts: [],
      id: 'a',
      deck: null,
      programs: [],
      loaded: [],
    });
    expect(migrateOperator({ version: 4, id: 'a' })).toEqual({
      version: 10,
      magic: false,
      spells: [],
      prepared: [],
      designs: [],
      arts: [],
      artSkill: null,
      darkArts: [],
      deck: null,
      programs: [],
      loaded: [],
      id: 'a',
      skillPoints: 0,
      skillCredit: {},
      boosts: 0,
      pendingFoci: 0,
      pendingEdges: 0,
    });
    expect(migrateOperator(null)).toBeNull();
  });
});
