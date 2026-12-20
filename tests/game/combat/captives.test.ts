import { describe, expect, it } from 'vitest';
import type { Character } from '../../../src/data/schemas/index.ts';
import { act } from '../../../src/game/combat/actions.ts';
import { concludeBattle, createBattle } from '../../../src/game/combat/battle.ts';
import { dispel } from '../../../src/game/combat/conditions.ts';
import { castMagic } from '../../../src/game/combat/spells.ts';
import type { Battle, CasterState, Combatant } from '../../../src/game/combat/types.ts';
import { createRng } from '../../../src/rules/rng.ts';
import { scriptedRng, scriptedThen } from '../../helpers/scripted-rng.ts';
import { data, standardBattle, starter, who } from './helpers.ts';

// docs/rules-adaptation.md, Morale, escape, and surrender: Spellbound captives (Sam's call).

/** Fizzwick with these spells prepared at `level`, slots to spare, and no arts. */
function mage(b: Battle, spells: string[], level: number): Combatant {
  const f = who(b, 'Fizzwick');
  Object.assign(f.caster as CasterState, {
    level,
    known: spells,
    prepared: spells,
    spellsLeft: 9,
    canCast: true,
    arts: [],
  });
  return f;
}

/** Fizzwick casts `id` at `target` with the given die faces first. */
function cast(b: Battle, id: string, level: number, target: Combatant, faces: number[]): void {
  const f = mage(b, [id], level);
  b.rng = scriptedThen(faces, createRng('captives'));
  castMagic(b, f, id, target.id, undefined);
}

const foes = (b: Battle) => b.combatants.filter((c) => c.side === 'enemy');

/** Ends the fight with `outcome`, every other standing foe slain. */
function end(b: Battle, outcome: 'party' | 'enemy' | 'draw'): void {
  for (const c of foes(b)) if (c.status === 'active') c.status = 'dead';
  b.outcome = outcome;
  concludeBattle(b);
}

const log = (b: Battle) => (b.log ?? []).join('\n');

describe('foes held out of a won fight by magic', () => {
  it('the enthralled of Ineluctable Shackles of Volition are taken captive', () => {
    const b = standardBattle([['thug-or-militia', 'thug-or-militia']]);
    const [a] = foes(b) as [Combatant];
    cast(b, 'ineluctable-shackles-of-volition', 1, a, [1]);
    expect([a.status, a.spellbound]).toEqual(['out', true]);
    end(b, 'party');
    expect(a).toMatchObject({ status: 'fled', surrendered: true });
    expect(log(b)).toContain(`${a.name} is taken captive.`);
  });

  it("the Prismatic Hemicycle's enthralled and senseless are taken captive, its stone is not", () => {
    const b = standardBattle([['thug-or-militia', 'thug-or-militia', 'thug-or-militia']]);
    const [a, c, d] = foes(b) as [Combatant, Combatant, Combatant];
    for (const x of [a, c, d]) Object.assign(x, { hp: 40, maxHp: 40 });
    const f = mage(b, ['the-dazzling-prismatic-hemicycle'], 9);
    // Each fails its save (1), then its d6: enthralled (6), stone (5), unconscious (3).
    b.rng = scriptedThen([1, 6, 1, 5, 1, 3], createRng('captives'));
    castMagic(b, f, 'the-dazzling-prismatic-hemicycle', undefined, undefined);
    expect([a, c, d].map((x) => [x.status, x.spellbound, x.petrified])).toEqual([
      ['out', true, false],
      ['out', false, true],
      ['out', true, false],
    ]);
    end(b, 'party');
    expect([a, c, d].map((x) => [x.status, x.surrendered])).toEqual([
      ['fled', true],
      ['out', false],
      ['fled', true],
    ]);
  });

  it('the turned to stone by Calcifying Scourge are not taken captive', () => {
    const b = standardBattle([['thug-or-militia', 'thug-or-militia']]);
    const [a] = foes(b) as [Combatant];
    cast(b, 'calcifying-scourge', 7, a, [1]);
    expect([a.status, a.spellbound, a.petrified]).toEqual(['out', true, true]);
    end(b, 'party');
    expect(a).toMatchObject({ status: 'out', surrendered: false });
    expect(log(b)).not.toContain('taken captive');
  });

  it('dispelled stone is flesh again, and can then be enthralled and taken', () => {
    const b = standardBattle([['thug-or-militia', 'thug-or-militia']]);
    const [a] = foes(b) as [Combatant];
    cast(b, 'calcifying-scourge', 7, a, [1]);
    dispel(b, a);
    expect([a.status, a.spellbound, a.petrified]).toEqual(['active', false, false]);
    cast(b, 'ineluctable-shackles-of-volition', 1, a, [1]);
    end(b, 'party');
    expect(a).toMatchObject({ status: 'fled', surrendered: true });
  });

  it("a dispel wakes the Hemicycle's senseless, who then fight on", () => {
    const b = standardBattle([['thug-or-militia', 'thug-or-militia']]);
    const [a] = foes(b) as [Combatant];
    Object.assign(a, { hp: 40, maxHp: 40 });
    const f = mage(b, ['the-dazzling-prismatic-hemicycle'], 9);
    b.rng = scriptedThen([1, 3, 20], createRng('captives'));
    castMagic(b, f, 'the-dazzling-prismatic-hemicycle', undefined, undefined);
    expect([a.status, a.spellbound]).toEqual(['out', true]);
    dispel(b, a);
    expect([a.status, a.spellbound]).toEqual(['active', false]);
  });

  it('those cowering from Turn False Life are taken only if they could surrender', () => {
    const snag = starter('snag');
    const priest: Character = {
      ...snag,
      classes: {
        current: 'blood-priest-partial-warrior',
        levels: { 'blood-priest-partial-warrior': 2 },
      },
      skills: { ...snag.skills, pray: 1 },
      attributes: { ...snag.attributes, base: { ...snag.attributes.base, wis: 14 } },
      arts: ['turn-false-life'],
      spells: { known: [], prepared: [] },
    };
    const b = createBattle({
      data,
      rng: createRng('captives'),
      party: [{ character: priest, row: 0, column: 0 }],
      enemies: [['zombie', 'zombie', 'thug-or-militia']],
      log: true,
    });
    // 2d6 = 2 + 2, plus level 2: both zombies fail their saves.
    b.rng = scriptedRng([2, 2, 1, 1]);
    act(b, who(b, 'Snag'), { kind: 'cast', magic: 'turn-false-life' });
    const [z1, z2] = foes(b) as [Combatant, Combatant];
    expect([z1.status, z2.status]).toEqual(['out', 'out']);
    z2.mind = 'sapient';
    end(b, 'party');
    expect([z1, z2].map((x) => [x.status, x.surrendered])).toEqual([
      ['out', false],
      ['fled', true],
    ]);
    expect(log(b)).toContain(`${z2.name} is taken captive.`);
  });

  it('takes a held beast only with a talker, and takes a boss', () => {
    for (const talks of [false, true]) {
      const b = standardBattle([['thug-or-militia', 'thug-or-militia', 'thug-or-militia']]);
      const [beast, boss] = foes(b) as [Combatant, Combatant];
      beast.mind = 'animal';
      b.talksToBeasts.party = talks;
      b.boss = boss.id;
      for (const x of [beast, boss]) Object.assign(x, { status: 'out', spellbound: true });
      end(b, 'party');
      expect([beast.surrendered, boss.surrendered]).toEqual([talks, true]);
    }
  });

  it('a lost or broken-off fight takes no one', () => {
    for (const outcome of ['enemy', 'draw'] as const) {
      const b = standardBattle([['thug-or-militia', 'thug-or-militia']]);
      const [a] = foes(b) as [Combatant];
      cast(b, 'ineluctable-shackles-of-volition', 1, a, [1]);
      end(b, outcome);
      expect(a).toMatchObject({ status: 'out', surrendered: false });
    }
  });

  it('takes neither the party spellbound nor a foe summoned', () => {
    const b = standardBattle([['thug-or-militia', 'thug-or-militia']]);
    const [a] = foes(b) as [Combatant];
    Object.assign(a, { status: 'out', spellbound: true, summoned: { by: 'x', monster: 'y' } });
    const grukk = who(b, 'Grukk');
    Object.assign(grukk, { status: 'out', spellbound: true });
    end(b, 'party');
    expect([a.status, grukk.status]).toEqual(['out', 'out']);
    expect(log(b)).not.toContain('taken captive');
  });
});
