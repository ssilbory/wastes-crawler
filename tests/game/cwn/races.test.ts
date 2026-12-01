import { describe, expect, it } from 'vitest';
import { magicRulesProblems } from '../../../src/data/cwn-check.ts';
import { evaluateBackground } from '../../../src/game/cwn/background.ts';
import { operatorCombatant } from '../../../src/game/cwn/combat/setup.ts';
import { evaluateOperator } from '../../../src/game/cwn/evaluate.ts';
import {
  hasTrait,
  raceCyber,
  raceNotice,
  raceOf,
  racePrice,
  raceRangedAc,
} from '../../../src/game/cwn/race.ts';
import { operatorSheet } from '../../../src/game/cwn/sheet.ts';
import { cwn, rules, soldier } from './fixture.ts';
import { graced, ofRace } from './mage-fixture.ts';

// Sam's calls, Chrome Wastes races (8f1).
const base = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
const jack = { id: 'cranial-jack', complication: null };

describe('the shipped races', () => {
  it('are five, with real skills and ids of their own', () => {
    expect(rules.magic.races.map((r) => r.id)).toEqual(['orc', 'elf', 'dwarf', 'goblin', 'troll']);
    expect(magicRulesProblems(cwn, rules.magic)).toEqual([]);
    const broken = {
      ...rules.magic,
      races: [
        { ...(raceOf(rules, 'orc') as NonNullable<ReturnType<typeof raceOf>>), id: 'soldier' },
        {
          ...(raceOf(rules, 'elf') as NonNullable<ReturnType<typeof raceOf>>),
          freeSkill: { kind: 'skill' as const, skill: 'juggle' },
        },
      ],
    };
    expect(magicRulesProblems(cwn, broken)).toEqual([
      'races/soldier: a background has that id',
      'races/elf: unknown skill juggle',
    ]);
  });
});

describe('a race as a background', () => {
  it('needs magic, and works as a CWN background does', () => {
    const orc = { id: 'orc', mode: 'pick' as const, picks: [1, 3] };
    expect(evaluateBackground(cwn, orc, base, {}, false, rules.magic.races).status).toEqual({
      state: 'error',
      message: 'races need a character made with magic',
    });
    const out = evaluateBackground(cwn, orc, base, {}, true, rules.magic.races);
    expect(out.status.state).toBe('ok');
    expect(out.skills).toMatchObject({ stab: 0, exert: 0, punch: 0 });
    expect(evaluateBackground(cwn, orc, base, {}, true).status.state).toBe('error');
    expect(ofRace('orc').background).toBe('orc');
  });
});

describe('the races’ traits', () => {
  it('say what they are', () => {
    expect(raceOf(rules, 'soldier')).toBeNull();
    expect(hasTrait(rules, ofRace('troll'), 'fast-healing')).toBe(true);
    expect(raceNotice(rules, ofRace('elf'))).toBe(1);
    expect(raceNotice(rules, ofRace('orc'))).toBe(0);
    expect(raceRangedAc(rules, 'goblin')).toBe(1);
    expect(raceRangedAc(rules, null)).toBe(0);
  });

  it('Ferocity adds to melee and unarmed lines, conjured blades too', () => {
    const orc = operatorCombatant(cwn, rules, ofRace('orc'), 'close');
    const plain = operatorCombatant(cwn, rules, ofRace('dwarf'), 'close');
    const line = (c: typeof orc, id: string) => c.weapons.find((w) => w.id === id);
    expect(line(orc, 'knife')?.damageBonus).toBe((line(plain, 'knife')?.damageBonus ?? 0) + 1);
    expect(line(orc, 'rifle')?.damageBonus).toBe(line(plain, 'rifle')?.damageBonus);
    const bladed = graced(['blades-of-will'], { background: 'orc' });
    const kit = operatorCombatant(cwn, rules, bladed, 'close').graced;
    const plainKit = operatorCombatant(cwn, rules, graced(['blades-of-will']), 'close').graced;
    expect(kit?.blades[0]?.shockBonus).toBe((plainKit?.blades[0]?.shockBonus ?? 0) + 1);
  });

  it('Small Target, and Iron Body’s room for Strain', () => {
    const goblin = operatorSheet(cwn, rules, ofRace('goblin'));
    const dwarf = operatorSheet(cwn, rules, ofRace('dwarf'));
    const orc = operatorSheet(cwn, rules, ofRace('orc'));
    expect(goblin.numbers.rangedAc - goblin.modifiers.dex).toBe(
      orc.numbers.rangedAc - orc.modifiers.dex + 1,
    );
    expect(dwarf.cyber.strainMax).toBe(ofRace('dwarf').scores.con + 1);
  });
});

describe('cyber for the races (Sam’s call)', () => {
  it('costs more, and trolls take a point more Strain a system', () => {
    expect(racePrice(rules, 'goblin', 1000)).toBe(1500);
    expect(racePrice(rules, 'elf', 1000)).toBe(1250);
    expect(racePrice(rules, null, 1000)).toBe(1000);
    expect(raceCyber(rules, 'troll')).toEqual({ strain: 1, strainMax: 0 });
    const troll = operatorSheet(cwn, rules, ofRace('troll', { cyber: [jack] }));
    const orc = operatorSheet(cwn, rules, ofRace('orc', { cyber: [jack] }));
    expect(troll.cyber.strain).toBe(orc.cyber.strain + 1);
  });

  it('counts the race’s price against Wired’s budget', () => {
    const wired = (id: string) =>
      evaluateOperator(
        cwn,
        rules,
        soldier({
          magic: true,
          background: { id, mode: 'pick', picks: [1, 3] },
          edges: ['wired', 'on-target'],
          cyber: ['enhanced-reflexes-ii'],
        }),
      ).steps.cyber;
    expect(wired('orc')).toEqual({
      state: 'error',
      message: "that cyber costs $312500, more than Wired's $200000",
    });
    expect(wired('soldier').state).toBe('error');
    // With no background picked, there's no race to price.
    expect(evaluateOperator(cwn, rules, soldier({ background: null })).numbers).not.toBeNull();
  });
});
