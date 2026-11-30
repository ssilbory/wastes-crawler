import { describe, expect, it } from 'vitest';
import { act } from '../../../../src/game/cwn/combat/actions.ts';
import type { CastAction } from '../../../../src/game/cwn/combat/casting.ts';
import type { MageKit } from '../../../../src/game/cwn/combat/types.ts';
import { battle, fighter, foe } from './helpers.ts';
import { caster, high, low, s } from './spell-helpers.ts';

// vendor/cwn-srd/ 6.1.3.4, 6.1.3.5; Sam's calls, Chrome Wastes mages. The mage is level 3.
const cast = (spell: string, target: string, patch: Partial<CastAction> = {}): CastAction =>
  ({ kind: 'cast', actor: 'm', spell, target, ...patch }) as CastAction;

function setup(spells: string[]) {
  const m = caster(spells);
  const ally = fighter('a', { hp: 4, strain: { taken: 0, room: 5 } });
  const g = foe('g');
  const g2 = foe('g2');
  const far = foe('far', { band: 'far' });
  const rider = foe('rider', { aboard: 'car' });
  const bot = foe('bot', { kind: 'machine', morale: null });
  const car = foe('car', { kind: 'vehicle' });
  const b = battle([m, ally, g, g2, far, rider, bot, car]);
  return { b, m, ally, g, g2, far, rider, bot, car };
}

describe('damage spells', () => {
  it('Blast: a d6 a level, a Physical save for half, Strain past the first', () => {
    const { b, m, g, bot } = setup(['blast']);
    act(b, s([2, 2, 2, 20]), cast('blast', 'g'));
    expect(g.hp).toBe(7);
    expect(b.log).toContain('g takes 3 concussive damage.');
    m.mainUsed = false;
    act(b, s([1, 1, 1]), cast('blast', 'bot'));
    expect(bot.hp).toBe(7);
    expect(m.strain).toEqual({ taken: 1, room: 9 });
  });

  it('Blastwave: every foe in the band, outside vehicles, a Strain each cast', () => {
    const { b, m, g, g2, far, rider, bot } = setup(['blastwave']);
    g2.soak = 5;
    act(b, high, cast('blastwave', 'g'));
    expect([g.hp, g2.hp, far.hp, rider.hp, bot.status]).toEqual([1, 6, 10, 10, 'destroyed']);
    expect(b.log).toContain('g2 takes 4 concussive damage (5 soaked).');
    expect(m.strain?.taken).toBe(1);
  });

  it('Stun: a d6 a level, a point a level on a save, never killing, once a fight', () => {
    const { b, m, g, g2 } = setup(['stun', 'stunwave']);
    act(b, s([20]), cast('stun', 'g'));
    expect(g.hp).toBe(7);
    expect(g.spell.immune).toEqual(['stun']);
    m.mainUsed = false;
    act(b, s([1, 6, 6, 6]), cast('stun', 'g2'));
    expect(g2.status).toBe('down');
    expect(m.mage).toMatchObject({ dayCommitted: 1 });
    const wave = setup(['stunwave']);
    wave.g2.spell.immune = ['stun'];
    act(wave.b, low, cast('stunwave', 'g'));
    expect([wave.g.hp, wave.g2.hp, wave.bot.hp]).toEqual([7, 10, 10]);
  });

  it('Arson: a Shoot attack with Cast, a d8 a level, once a fight', () => {
    const { b, m, g, g2 } = setup(['arson']);
    g2.cover = true;
    act(b, low, cast('arson', 'g2'));
    expect(b.log).toContain('The flames miss g2.');
    expect(g2.spell.immune).toEqual([]);
    m.mainUsed = false;
    act(b, high, cast('arson', 'g'));
    expect(g.status).toBe('dead');
    expect(g.spell.immune).toEqual(['arson']);
  });
});

describe('spells on minds', () => {
  it('Emotion: fear and a Morale check; with the day’s Effort, the whole band', () => {
    const { b, m, g, g2, bot } = setup(['emotion']);
    act(b, s([20]), cast('emotion', 'g'));
    expect(b.log).toContain('g keeps their nerve.');
    m.mainUsed = false;
    act(b, s([1, 1, 1]), cast('emotion', 'g'));
    expect(b.log).toContain('g is shaken but holds.');
    m.mainUsed = false;
    act(b, s([1, 6, 6, 1, 6, 6]), cast('emotion', 'g', { day: true }));
    expect([g.status, g2.status, bot.status]).toEqual(['fled', 'fled', 'up']);
    const brave = setup(['emotion']);
    brave.g.morale = null;
    act(brave.b, low, cast('emotion', 'g'));
    expect(brave.b.log).toContain('g keeps their nerve.');
  });

  it('Paralysis: a d8 a level over its hit points, then a Mental save', () => {
    const { b, m, g, g2 } = setup(['paralysis']);
    act(b, s([1, 1, 1]), cast('paralysis', 'g'));
    expect(b.log).toContain('g shrugs off the Paralysis.');
    expect(g.spell.immune).toEqual(['paralysis']);
    m.mainUsed = false;
    act(b, s([8, 8, 8, 20]), cast('paralysis', 'g2'));
    expect(g2.spell.loseMain).toBe(true);
    const held = setup(['paralysis']);
    act(held.b, s([8, 8, 8, 1]), cast('paralysis', 'g'));
    expect(held.g).toMatchObject({ status: 'disabled', spell: { paralyzed: true } });
  });

  it('Compulsion: a Mental save, or the command; a save makes it immune', () => {
    const { b, m, g, g2 } = setup(['compulsion']);
    act(b, s([20]), cast('compulsion', 'g'));
    expect(g.spell.immune).toEqual(['compulsion']);
    m.mainUsed = false;
    act(b, s([1]), cast('compulsion', 'g2', { order: 'attack-ally' }));
    expect(g2.spell.compelled).toBe('attack-ally');
    const run = setup(['compulsion']);
    act(run.b, s([1]), cast('compulsion', 'g'));
    expect(run.g.spell.compelled).toBe('flee');
    expect(run.b.log).toContain('g is compelled to flee.');
  });

  it('Curse and Slow last a round a level', () => {
    const { b, m, g, g2 } = setup(['curse', 'slow']);
    act(b, high, cast('curse', 'g'));
    expect(g.spell.curse).toEqual({ penalty: 1, until: 3 });
    m.mainUsed = false;
    act(b, high, cast('slow', 'g2'));
    expect(g2.spell).toMatchObject({ slow: { until: 4, dice: 2 }, immune: ['slow'] });
  });
});

describe('spells on the crew', () => {
  it('Bless, Haste, Combat Precognition, and Disrupt', () => {
    const { b, m, ally } = setup(['bless', 'haste', 'combat-precognition', 'disrupt']);
    (m.mage as MageKit).effort = 4;
    act(b, high, cast('bless', 'a'));
    expect(ally.spell.bless).toBe(3);
    for (const [spell, faces] of [
      ['haste', [2]],
      ['combat-precognition', []],
      ['disrupt', []],
    ] as const) {
      m.mainUsed = false;
      act(b, s([...faces]), cast(spell, spell === 'disrupt' ? 'm' : 'a'));
    }
    expect(ally.spell).toMatchObject({ haste: { until: 3, usedRound: null }, precog: true });
    expect((m.mage as MageKit).disrupt).toBe(3);
  });

  it('Heal Injury: stabilizes the dying, or heals and lifts Frailty, for a Strain', () => {
    const { b, m, ally } = setup(['heal-injury']);
    ally.frail = true;
    act(b, s([6]), cast('heal-injury', 'a'));
    expect(ally).toMatchObject({ hp: 10, frail: false, strain: { taken: 1 } });
    expect(b.log).toContain('a is healed for 6.');
    ally.status = 'mortal';
    m.mainUsed = false;
    act(b, high, cast('heal-injury', 'a'));
    expect(ally.status).toBe('stable');
  });

  it('Triage: stabilizes, for a Strain, or none with the day’s Effort', () => {
    const { b, m, ally } = setup(['triage']);
    ally.status = 'mortal';
    act(b, high, cast('triage', 'a'));
    expect(ally).toMatchObject({ status: 'stable', strain: { taken: 1 } });
    ally.status = 'mortal';
    m.mainUsed = false;
    act(b, high, cast('triage', 'a', { day: true }));
    expect(ally).toMatchObject({ status: 'stable', strain: { taken: 1 } });
  });

  it('Dispel ends every spell on its target', () => {
    const { b, m, g, ally } = setup(['dispel']);
    g.status = 'disabled';
    g.spell.paralyzed = true;
    g.spell.curse = { penalty: 1, until: 9 };
    act(b, high, cast('dispel', 'g'));
    expect(g).toMatchObject({ status: 'up', spell: { paralyzed: false, curse: null } });
    ally.spell.bless = 5;
    m.mainUsed = false;
    act(b, high, cast('dispel', 'a'));
    expect(ally).toMatchObject({ status: 'up', spell: { bless: null } });
    expect(b.log).toContain('The spells on a unravel.');
  });
});
