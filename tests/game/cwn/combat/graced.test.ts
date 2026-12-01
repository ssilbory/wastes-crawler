import { describe, expect, it } from 'vitest';
import { act, whyNot } from '../../../../src/game/cwn/combat/actions.ts';
import { artCheck, instinctLeft, magicSave } from '../../../../src/game/cwn/combat/arts.ts';
import { aim, attack, hurt } from '../../../../src/game/cwn/combat/attack.ts';
import { startSpellTurn } from '../../../../src/game/cwn/combat/conditions.ts';
import { operatorCombatant } from '../../../../src/game/cwn/combat/setup.ts';
import type { Combatant, GracedKit, HackKit } from '../../../../src/game/cwn/combat/types.ts';
import { cwn, rules } from '../fixture.ts';
import { graced, mage } from '../mage-fixture.ts';
import { battle, fighter, foe, knife, nth, weapon } from './helpers.ts';
import { high, low, s } from './spell-helpers.ts';

// vendor/cwn-srd/ 3.6.7.7 Enhanced Reflexes, 6.3.1.1 the arts; Sam's calls, Chrome Wastes Graced.
const art = (patch: Partial<GracedKit> = {}): GracedKit => ({
  level: 3,
  pavis: false,
  spiritbane: false,
  rerollRound: null,
  vitality: false,
  blades: [],
  conjuredRound: null,
  instinct: null,
  skill: null,
  ...patch,
});
const ghostOf = (id = 'gh') =>
  foe(id, { kind: 'spirit', band: 'melee', hp: 20, maxHp: 20, meleeAc: 10 });

describe('a Graced as a combatant', () => {
  it('carries the lit arts, and only them', () => {
    const o = graced(
      [
        'occult-pavis',
        'spiritbane',
        'refulgent-vitality',
        'blades-of-will',
        'martial-instinct',
        'arcane-skill',
        'hand-of-doom',
      ],
      { level: 8, artSkill: 'heal', inventory: [] },
    );
    const c = operatorCombatant(cwn, rules, o, 'close');
    expect(c.graced).toMatchObject({
      level: 8,
      pavis: true,
      spiritbane: true,
      vitality: true,
      instinct: 1,
      skill: 'heal',
    });
    expect(c.hasMedkit).toBe(true);
    const sword = c.graced?.blades.find((b) => b.id === 'blade:sword');
    expect(sword).toMatchObject({ name: 'Sword of will', melee: true });
    const fist = nth(c.weapons, c.weapons.length - 1);
    expect(fist).toMatchObject({
      id: 'unarmed-attack',
      name: 'Hand of Doom',
      damage: { count: 1, sides: 10 },
      shock: { damage: 2, maxAc: 15 },
      nonLethal: false,
    });
    const plain = operatorCombatant(cwn, rules, graced([], { level: 8 }), 'close');
    expect(plain.graced).toBeNull();
    expect(fist.hit).toBe(nth(plain.weapons, plain.weapons.length - 1).hit + 2);
    expect(operatorCombatant(cwn, rules, mage(), 'close').reflexes).toBeNull();
  });

  it('takes the best of installed Enhanced Reflexes and Alacrity', () => {
    const er = { id: 'enhanced-reflexes-i', complication: null };
    const wired = operatorCombatant(cwn, rules, mage({ cyber: [er] }), 'close');
    expect(wired.reflexes).toEqual({ uses: 1, move: false, usedRound: null, action: false });
    const both = graced(['alacrity-improved'], { cyber: [er], level: 8 });
    expect(operatorCombatant(cwn, rules, both, 'close').reflexes).toMatchObject({
      uses: 1,
      move: true,
    });
    const top = graced(['alacrity-sublime'], { cyber: [er], level: 8 });
    expect(operatorCombatant(cwn, rules, top, 'close').reflexes).toMatchObject({ uses: 2 });
  });
});

describe('Enhanced Reflexes and Alacrity in a fight', () => {
  it('gives a bonus Main action (and Move), once a round, as the uses last', () => {
    const c = fighter('a', { reflexes: { uses: 2, move: true, usedRound: null, action: false } });
    const b = battle([c, foe('g')]);
    const go = { kind: 'reflexes' as const, actor: 'a' };
    expect(whyNot(b, { kind: 'reflexes', actor: 'g' })).toBe('it isn’t their turn');
    expect(whyNot(b, go)).toBe('take the Main action first');
    c.mainUsed = true;
    c.moveUsed = true;
    expect(act(b, high, go)).toBeNull();
    expect(c).toMatchObject({ mainUsed: false, moveUsed: false });
    expect(b.log).toContain('a moves in a blur: another action and a move.');
    c.mainUsed = true;
    expect(whyNot(b, go)).toBe('once a round');
    b.round = 2;
    c.reflexes = { uses: 0, move: false, usedRound: 1, action: false };
    expect(whyNot(b, go)).toBe('their reflexes are spent this fight');
    c.reflexes = { uses: 1, move: false, usedRound: 1, action: false };
    c.moveUsed = true;
    act(b, high, go);
    expect(c.moveUsed).toBe(true);
    expect(b.log).toContain('a moves in a blur: another action.');
    expect(whyNot(battle([fighter('x'), foe('g')]), { kind: 'reflexes', actor: 'x' })).toBe(
      'no reflexes to call on',
    );
  });

  it('can’t go to cyberspace, until the next turn', () => {
    const kit: HackKit = {
      cpu: 3,
      verbs: { glitch: { name: 'Glitch', access: 1, checkMod: 0 } },
      program: 1,
      int: 0,
      penalty: 0,
      hacker: true,
    };
    const c = fighter('a', {
      kit,
      reflexes: { uses: 1, move: false, usedRound: 1, action: true },
    });
    const d = foe('d', { kind: 'drone', hackable: true });
    const b = battle([c, d]);
    const hack = { kind: 'hack' as const, actor: 'a', verb: 'glitch', target: 'd' };
    expect(whyNot(b, hack)).toBe('a reflexes action can’t go to cyberspace');
    expect(whyNot(b, { kind: 'command', actor: 'a', machine: 'd', target: 'd' })).toBe(
      'a reflexes action can’t go to cyberspace',
    );
    expect(whyNot(b, { ...hack, free: true })).not.toBe('a reflexes action can’t go to cyberspace');
    startSpellTurn(c);
    expect(c.reflexes?.action).toBe(false);
  });
});

describe('Blades of Will', () => {
  it('conjures one blade a turn, in place of the last, and it touches spirit forms', () => {
    const o = graced(['blades-of-will'], { level: 3 });
    const c = operatorCombatant(cwn, rules, o, 'melee');
    const kit = c.graced as GracedKit;
    const carried = c.weapons.length;
    const g = ghostOf();
    g.spirit = {
      summoner: 'x',
      ritual: false,
      hitDice: 1,
      form: 'spirit',
      powers: [],
      level: 1,
      readyRound: 1,
      uses: {},
      misleadRound: null,
      aura: null,
    };
    const b = battle([c, g]);
    expect(whyNot(b, { kind: 'conjure', actor: c.id, blade: 999 })).toBe('no such blade');
    act(b, high, { kind: 'conjure', actor: c.id, blade: 0 });
    expect(c.weapons.length).toBe(carried + 1);
    const blade = nth(c.weapons, carried);
    expect(b.log).toContain(`Rook conjures a ${nth(kit.blades, 0).name}.`);
    expect(whyNot(b, { kind: 'conjure', actor: c.id, blade: 1 })).toBe('a blade a turn');
    b.round = 2;
    act(b, high, { kind: 'conjure', actor: c.id, blade: 1 });
    expect(c.weapons.length).toBe(carried + 1);
    expect(aim(b, c, blade, g).ok).toBe(true);
    expect(aim(b, c, knife(), g).ok).toBe(false);
    expect(
      whyNot(battle([fighter('x'), foe('g')]), { kind: 'conjure', actor: 'x', blade: 0 }),
    ).toBe('no Blades of Will');
  });
});

describe('arts in an attack', () => {
  it('Martial Instinct rolls the hit twice while its rolls last', () => {
    const c = fighter('a', { graced: art({ instinct: 1 }), weapons: [weapon({ hit: 0 })] });
    const g = foe('g', { rangedAc: 15, hp: 50, maxHp: 50 });
    const b = battle([c, g]);
    // The first d20 misses, the second hits; the better is kept.
    attack(b, s([2, 18]), c, nth(c.weapons, 0), g);
    expect(g.hp).toBeLessThan(50);
    expect(instinctLeft(c)).toBe(0);
    attack(b, s([18, 2]), c, nth(c.weapons, 0), g);
    expect(c.dayUses['martial-instinct']).toBe(1);
    expect(instinctLeft(fighter('x'))).toBe(0);
    const two = fighter('t', { graced: art({ instinct: 2 }), weapons: [weapon({ hit: 0 })] });
    attack(b, s([2, 2]), two, nth(two.weapons, 0), g);
    attack(b, s([2, 2]), two, nth(two.weapons, 0), g);
    expect(two.dayUses['martial-instinct']).toBe(2);
  });

  it('Spiritbane adds the level against spirits, and buys a reroll a round with Strain', () => {
    const c = fighter('a', {
      graced: art({ spiritbane: true, level: 4 }),
      strain: { taken: 0, room: 1 },
      weapons: [knife({ hit: 0, trauma: null })],
      band: 'melee',
    });
    const g = ghostOf();
    const b = battle([c, g]);
    attack(b, s([1, 20]), c, nth(c.weapons, 0), g);
    expect(b.log).toContain('a strains for another blow at gh.');
    expect(c.strain).toEqual({ taken: 1, room: 0 });
    // 1d4 at full, +4 for Spiritbane.
    expect(g.hp).toBe(12);
    attack(b, s([1]), c, nth(c.weapons, 0), g);
    expect(c.strain?.taken).toBe(1);
    const tired = fighter('t', {
      graced: art({ spiritbane: true }),
      strain: { taken: 0, room: 0 },
      weapons: [knife({ hit: 0 })],
      band: 'melee',
    });
    const b2 = battle([tired, ghostOf('g2')]);
    attack(b2, s([1]), tired, nth(tired.weapons, 0), nth(b2.combatants, 1));
    expect(tired.strain?.taken).toBe(0);
    const man = foe('m', { band: 'melee', hp: 20 });
    attack(battle([c, man]), high, c, nth(c.weapons, 0), man);
    expect(man.hp).toBe(16);
  });

  it('Occult Pavis rolls saves against magic twice', () => {
    const shielded = fighter('a', { graced: art({ pavis: true }) });
    expect(magicSave(s([1, 20]), shielded, 15)).toBe(true);
    expect(magicSave(s([1, 20]), fighter('b'), 15)).toBe(false);
    expect(magicSave(low, shielded, 15)).toBe(false);
  });

  it('Arcane Skill adds one to its skill’s checks', () => {
    expect(artCheck(fighter('a', { graced: art({ skill: 'heal' }) }), 'heal')).toBe(1);
    expect(artCheck(fighter('a'), 'heal')).toBe(0);
  });
});

describe('Refulgent Vitality', () => {
  it('stabilizes on falling, unless killed outright or Frail', () => {
    const c = fighter('a', { graced: art({ vitality: true }) });
    const b = battle([c, foe('g')]);
    hurt(b, high, c, 20, false);
    expect(c.status).toBe('stable');
    expect(b.log).toContain('a falls, and their flesh knits: stable.');
    const t = fighter('t', { graced: art({ vitality: true }), traumatized: true });
    // A failed Physical save, then a Major Injury roll short of death.
    hurt(b, s([1, 5]), t, 20, false);
    expect(t.status).toBe('stable');
    expect(nth(b.log, b.log.length - 1)).toMatch(/^t falls, and their flesh knits: stable, with/);
    const dead = fighter('d', { graced: art({ vitality: true }), traumatized: true });
    hurt(b, s([1, 1]), dead, 20, false);
    expect(dead.status).toBe('dead');
    const frail = fighter('f', { graced: art({ vitality: true }), frail: true });
    hurt(b, high, frail, 20, false);
    expect(frail.status).toBe('dead');
  });

  it('leaves everyone else mortally wounded, as before', () => {
    const c: Combatant = fighter('a', { traumatized: true });
    const b = battle([c]);
    hurt(b, s([1, 5]), c, 20, false);
    expect(nth(b.log, 0)).toMatch(/^a is mortally wounded, with a major injury/);
  });
});
