import { describe, expect, it } from 'vitest';
import { act, whyNot } from '../../../../src/game/cwn/combat/actions.ts';
import { attack } from '../../../../src/game/cwn/combat/attack.ts';
import { autoTurn, finishTurn } from '../../../../src/game/cwn/combat/ai.ts';
import { beginTurn, endTurn } from '../../../../src/game/cwn/combat/round.ts';
import { addStrain, canStrain, forceStrain } from '../../../../src/game/cwn/combat/spell-state.ts';
import type { MageKit } from '../../../../src/game/cwn/combat/types.ts';
import { battle, fighter, foe, knife, nth, weapon } from './helpers.ts';
import { caster, high, low, s } from './spell-helpers.ts';

// vendor/cwn-srd/ 6.1.3.3, 6.1.3.5, 2.5.2; Sam's calls, Chrome Wastes mages.
const hasten = { kind: 'hasten' as const, actor: 'a' };

describe('Haste’s extra action', () => {
  it('comes once a round, after the Main action, for growing Strain', () => {
    const a = fighter('a', { strain: { taken: 0, room: 1 } });
    const b = battle([a, foe('g')]);
    expect(whyNot(b, hasten)).toBe('not Hasted');
    a.spell.haste = { until: 0, usedRound: null };
    expect(whyNot(b, hasten)).toBe('not Hasted');
    a.spell.haste = { until: 3, usedRound: null };
    expect(whyNot(b, hasten)).toBe('take the Main action first');
    a.mainUsed = true;
    expect(act(b, high, hasten)).toBeNull();
    expect(a).toMatchObject({ mainUsed: false, dayUses: { haste: 1 }, strain: { taken: 0 } });
    expect(a.spell.hasteAction).toBe(true);
    expect(whyNot(b, hasten)).toBe('Haste’s extra action is spent this round');
    b.round = 2;
    a.mainUsed = true;
    a.dayUses = { haste: 2 };
    expect(whyNot(b, hasten)).toBe('too much System Strain');
    a.dayUses = { haste: 1 };
    act(b, high, hasten);
    expect(a.strain).toEqual({ taken: 1, room: 0 });
  });
});

describe('System Strain', () => {
  it('is never refused to those who don’t track it', () => {
    const g = foe('g');
    expect(canStrain(g, 99)).toBe(true);
    expect(forceStrain(battle([g]), g, 5)).toBe(true);
    const a = fighter('a', { strain: { taken: 0, room: 2 } });
    addStrain(a, 0);
    expect(a.strain).toEqual({ taken: 0, room: 2 });
  });
});

describe('a turn and a round', () => {
  it('a turn lost to overcasting', () => {
    const a = fighter('a');
    const b = battle([a]);
    a.spell.skipTurn = true;
    beginTurn(b, 'party');
    expect(a).toMatchObject({ mainUsed: true, moveUsed: true, spell: { skipTurn: false } });
    a.spell.loseMain = true;
    beginTurn(b, 'party');
    expect(a).toMatchObject({ mainUsed: true, moveUsed: false, spell: { loseMain: false } });
  });

  it('spells run out at the end of their last round, and the knocked out wake', () => {
    const a = fighter('a', { status: 'down' });
    const d = fighter('d', { status: 'dead' });
    const g = foe('g');
    const b = battle([a, d, g], { turn: 'enemy' });
    a.spell.bless = 1;
    a.spell.curse = { penalty: 1, until: 1 };
    a.spell.slow = { until: 1, dice: 1 };
    a.spell.haste = { until: 1, usedRound: 1 };
    a.spell.outUntil = 1;
    d.spell.outUntil = 1;
    g.spell.bless = 2;
    g.spell.curse = { penalty: 1, until: 2 };
    g.spell.slow = { until: 2, dice: 1 };
    g.spell.haste = { until: 2, usedRound: null };
    endTurn(b);
    expect(b.round).toBe(2);
    expect(a.spell).toMatchObject({ bless: null, curse: null, slow: null, haste: null });
    expect(a.status).toBe('up');
    expect(b.log).toContain('a comes to.');
    expect(d).toMatchObject({ status: 'dead', spell: { outUntil: null } });
    expect(g.spell).toMatchObject({ bless: 2, curse: { until: 2 }, slow: { until: 2 } });
  });

  it('the Cursed and Slowed save as the round ends', () => {
    const g = foe('g');
    g.spell.curse = { penalty: 1, until: 9 };
    g.spell.slow = { until: 9, dice: 1 };
    const b = battle([fighter('a'), g], { turn: 'party', first: 'party' });
    finishTurn(b, low);
    expect(g.spell.curse).not.toBeNull();
    b.turn = 'enemy';
    finishTurn(b, low);
    expect(g.spell.curse).not.toBeNull();
    b.turn = 'enemy';
    b.winner = null;
    finishTurn(b, high);
    expect(g.spell).toMatchObject({ curse: null, slow: null });
    expect(b.log).toEqual(
      expect.arrayContaining(['g throws off the Curse.', 'g shakes off the Slow.']),
    );
    g.spell.curse = { penalty: 1, until: 9 };
    b.turn = 'enemy';
    b.winner = 'party';
    finishTurn(b, high);
    expect(g.spell.curse).not.toBeNull();
  });
});

describe('a foe under a spell', () => {
  it('flees, or turns on its own, at Compulsion’s command', () => {
    const g = foe('g');
    const g2 = foe('g2', { hp: 30, maxHp: 30 });
    const b = battle([fighter('a'), g, g2], { turn: 'enemy' });
    g.spell.compelled = 'attack-ally';
    autoTurn(b, high, g);
    expect(b.log).toContain('g turns on g2.');
    expect(g2.hp).toBeLessThan(30);
    expect(g.spell.compelled).toBeNull();
    g.spell.compelled = 'flee';
    autoTurn(b, high, g);
    expect(g.status).toBe('fled');
    g2.spell.compelled = 'attack-ally';
    autoTurn(b, high, g2);
    expect(b.log).toContain('g2 stands confused, finding no one to turn on.');
    // An ally out of its blade's reach is no target either.
    const k = foe('k', { weapons: [knife()] });
    const out = foe('out', { band: 'far' });
    const b2 = battle([fighter('a'), k, out], { turn: 'enemy' });
    k.spell.compelled = 'attack-ally';
    autoTurn(b2, high, k);
    expect(b2.log).toContain('k stands confused, finding no one to turn on.');
  });

  it('takes Slow’s damage while it can bear it, else loses its action', () => {
    const g = foe('g', { hp: 13, maxHp: 13 });
    const b = battle([fighter('a'), g], { turn: 'enemy' });
    g.spell.slow = { until: 9, dice: 2 };
    autoTurn(b, s([6, 6, 20]), g);
    expect(b.log).toContain('g pushes through the Slow for 6 damage.');
    expect(g.hp).toBe(7);
    g.mainUsed = false;
    g.hp = 13;
    autoTurn(b, s([6, 6, 1]), g);
    expect(g.hp).toBe(1);
    g.mainUsed = false;
    const before = b.log.length;
    autoTurn(b, high, g);
    expect(b.log[before]).toBe('g struggles against the Slow and loses their action.');
    g.mainUsed = true;
    const now = b.log.length;
    autoTurn(b, high, g);
    expect(b.log.slice(now).some((l) => l.includes('Slow'))).toBe(false);
  });
});

describe('spells on an attack', () => {
  it('Bless and Curse change hit, damage, and Shock (6.1.3.5)', () => {
    const a = fighter('a', { weapons: [weapon({ hit: 0, trauma: null })] });
    const g = foe('g', { hp: 30, maxHp: 30, rangedAc: 21 });
    const b = battle([a, g]);
    a.spell.bless = 1;
    attack(b, s([20, 1]), a, nth(a.weapons, 0), g);
    expect(b.log.at(-1)).toBe('a hits g with Heavy Pistol for 2.');
    a.spell.bless = null;
    a.spell.curse = { penalty: 1, until: 1 };
    attack(b, s([20]), a, nth(a.weapons, 0), g);
    expect(b.log.at(-1)).toBe('a misses g with Heavy Pistol.');
    const k = fighter('k', { band: 'melee', weapons: [knife({ shockBonus: 0 })] });
    const t = foe('t', { band: 'melee', hp: 30, maxHp: 30, meleeAc: 14 });
    k.spell.bless = 1;
    attack(battle([k, t]), s([1]), k, nth(k.weapons, 0), t);
    expect(t.hp).toBe(28);
  });

  it('Combat Precognition rolls a miss again, for Strain growing each use (6.1.3.5)', () => {
    const a = fighter('a', { strain: { taken: 0, room: 2 } });
    const g = foe('g', { hp: 30, maxHp: 30 });
    const b = battle([a, g]);
    a.spell.precog = true;
    attack(b, s([1, 20, 1, 1]), a, nth(a.weapons, 0), g);
    expect(b.log).toContain('a saw that miss coming and tries again.');
    expect(a).toMatchObject({ strain: { taken: 1 }, dayUses: { 'combat-precognition': 1 } });
    expect(g.hp).toBeLessThan(30);
    // The second use would cost 2, more than the 1 left.
    attack(b, s([1]), a, nth(a.weapons, 0), g);
    expect(a.strain?.taken).toBe(1);
  });

  it('Disrupt rides the next punch, with Cast to hit, a Physical save against it', () => {
    const fist = knife({
      id: 'unarmed-attack',
      name: 'Unarmed',
      damage: { count: 1, sides: 2, modifier: 0 },
      shock: null,
      trauma: null,
      hit: 0,
    });
    const m = caster(['disrupt'], { band: 'melee', weapons: [fist] });
    const g = foe('g', { band: 'melee', hp: 40, maxHp: 40, meleeAc: 21 });
    const b = battle([m, g]);
    const mage = m.mage as MageKit;
    mage.disrupt = 3;
    // A natural 20 with Cast-1 hits AC 21; then a failed save and 3d8.
    attack(b, s([20, 2, 1, 8, 8, 8]), m, fist, g);
    expect(g.hp).toBe(14);
    expect(b.log).toContain('The Disrupt tears into g for 24 more.');
    expect(mage.disrupt).toBeNull();
    mage.disrupt = 3;
    attack(b, s([1]), m, fist, g);
    expect(mage.disrupt).toBe(3);
    attack(b, s([20, 2, 20]), m, fist, g);
    expect(b.log).toContain('g shrugs off the Disrupt.');
    const bot = foe('bot', { kind: 'machine', band: 'melee', hp: 40, maxHp: 40, meleeAc: 5 });
    mage.disrupt = 1;
    attack(battle([m, bot]), s([20, 2, 8]), m, fist, bot);
    expect(bot.hp).toBe(30);
  });

  it('keeps a mage hurt this round from casting (6.1.3.2)', () => {
    const a = fighter('a');
    const b = battle([a, foe('g')], { round: 4 });
    attack(b, high, nth(b.combatants, 1), nth(nth(b.combatants, 1).weapons, 0), a);
    expect(a.hurtRound).toBe(4);
  });
});
