import { describe, expect, it } from 'vitest';
import { act, whyNot } from '../../../../src/game/cwn/combat/actions.ts';
import { commitment, type CastAction } from '../../../../src/game/cwn/combat/casting.ts';
import type { Combatant, MageKit } from '../../../../src/game/cwn/combat/types.ts';
import { battle, fighter, foe, nth } from './helpers.ts';
import { caster, high, kit, prep, s } from './spell-helpers.ts';

// vendor/cwn-srd/ 6.1.1, 6.1.3.2, 6.1.3.3, 6.1.3.5; Sam's calls, Chrome Wastes mages.
const cast = (spell: string, target: string, patch: Partial<CastAction> = {}): CastAction =>
  ({ kind: 'cast', actor: 'm', spell, target, ...patch }) as CastAction;
const ALL = [
  'blast',
  'blastwave',
  'stun',
  'disrupt',
  'bless',
  'triage',
  'heal-injury',
  'dispel',
  'emotion',
];

function setup(patch: Partial<Combatant> = {}) {
  const m = caster(ALL, patch);
  const ally = fighter('a');
  const g = foe('g');
  const bot = foe('bot', { kind: 'machine', morale: null });
  const car = foe('car', { kind: 'vehicle' });
  const b = battle([m, ally, g, bot, car]);
  return { m, ally, g, bot, car, b };
}

describe('casting needs', () => {
  it('a mage with the spell prepared and the Main action', () => {
    const { b } = setup();
    b.combatants.push(fighter('x'));
    expect(whyNot(b, { kind: 'cast', actor: 'x', spell: 'blast', target: 'g' })).toBe(
      'no spells to cast',
    );
    expect(whyNot(b, cast('curse', 'g'))).toBe('that spell isn’t prepared');
    nth(b.combatants, 0).mainUsed = true;
    expect(whyNot(b, cast('blast', 'g'))).toBe('the Main action is spent');
  });

  it('no Haste action, no wound this round, and not the wheel (6.1.3.2)', () => {
    const { b, m } = setup();
    m.spell.hasteAction = true;
    expect(whyNot(b, cast('blast', 'g'))).toBe('Haste’s extra action can’t cast');
    m.spell.hasteAction = false;
    m.hurtRound = 1;
    expect(whyNot(b, cast('blast', 'g'))).toBe('too hurt this round to cast');
    m.hurtRound = 0;
    expect(whyNot(b, cast('blast', 'g'))).toBeNull();
    m.driving = true;
    expect(whyNot(b, cast('blast', 'g'))).toBe('the driver is busy driving');
    m.driving = false;
    m.aboard = 'car-x';
    // A passenger casts, at foes outside.
    expect(whyNot(b, cast('blast', 'g'))).toBeNull();
  });

  it('Effort, unless overcast, and room for the caster’s Strain', () => {
    const { b, m } = setup();
    (m.mage as MageKit).effort = 0;
    expect(whyNot(b, cast('blast', 'g'))).toBe('no Effort left');
    expect(whyNot(b, cast('blast', 'g', { overcast: true }))).toBeNull();
    (m.mage as MageKit).effort = 3;
    m.strain = { taken: 10, room: 0 };
    expect(whyNot(b, cast('blastwave', 'g'))).toBe('too much System Strain');
    expect(whyNot(b, cast('blast', 'g'))).toBeNull();
  });

  it('Blastwave and Stunwave once a fight, unless overcast', () => {
    const { b, m } = setup();
    (m.mage as MageKit).castThisScene = ['blastwave'];
    expect(whyNot(b, cast('blastwave', 'g'))).toBe('once a fight, unless overcast');
    expect(whyNot(b, cast('blastwave', 'g', { overcast: true }))).toBeNull();
  });

  it('a target the spell can reach', () => {
    const { b, ally, g, bot } = setup();
    expect(whyNot(b, cast('blast', 'nobody'))).toBe('no such target');
    expect(whyNot(b, cast('disrupt', 'a'))).toBe('it can only be cast on the caster');
    expect(whyNot(b, cast('disrupt', 'm'))).toBeNull();
    expect(whyNot(b, cast('blast', 'car'))).toBe('not on a vehicle');
    g.aboard = 'car';
    expect(whyNot(b, cast('blast', 'g'))).toBe('inside a vehicle');
    g.aboard = null;
    g.spell.immune = ['stun'];
    expect(whyNot(b, cast('stun', 'g'))).toBe("g can't be hit by it again this fight");
    expect(whyNot(b, cast('blast', 'a'))).toBe('cast it at a foe');
    expect(whyNot(b, cast('stun', 'bot'))).toBe('it has no mind to touch');
    expect(whyNot(b, cast('blast', 'bot'))).toBeNull();
    bot.status = 'destroyed';
    expect(whyNot(b, cast('blast', 'bot'))).toBe('cast it at a foe');
    expect(whyNot(b, cast('bless', 'g'))).toBe('cast it on the crew');
    ally.status = 'down';
    expect(whyNot(b, cast('bless', 'a'))).toBe('they can’t act');
  });

  it('touch spells for the right patients, and their Strain (6.1.3.5)', () => {
    const { b, ally } = setup();
    b.combatants.push(fighter('d', { kind: 'drone', status: 'mortal' }));
    expect(whyNot(b, cast('triage', 'd'))).toBe('cast it on the crew');
    expect(whyNot(b, cast('triage', 'a'))).toBe('no one dying there');
    ally.status = 'mortal';
    ally.strain = { taken: 10, room: 0 };
    expect(whyNot(b, cast('triage', 'a'))).toBe('too much Strain: commit the day');
    expect(whyNot(b, cast('triage', 'a', { day: true }))).toBeNull();
    expect(whyNot(b, cast('heal-injury', 'a'))).toBe("a can't bear more System Strain");
    ally.strain = null;
    expect(whyNot(b, cast('heal-injury', 'a'))).toBeNull();
    ally.status = 'dead';
    expect(whyNot(b, cast('heal-injury', 'a'))).toBe('beyond its help');
  });

  it('Dispel at anyone up, or held by Paralysis', () => {
    const { b, g } = setup();
    expect(whyNot(b, cast('dispel', 'a'))).toBeNull();
    g.status = 'disabled';
    expect(whyNot(b, cast('dispel', 'g'))).toBe('no spells to end there');
    g.spell.paralyzed = true;
    expect(whyNot(b, cast('dispel', 'g'))).toBeNull();
  });
});

describe('committing Effort (6.1.1)', () => {
  it('follows the spell, Stun past the first, and the player’s choice', () => {
    const m = kit([]);
    const a: Extract<CastAction, { kind: 'cast' }> = {
      kind: 'cast',
      actor: 'm',
      spell: 'emotion',
      target: 'g',
    };
    expect(commitment(m, prep('blast'), a)).toBe('day');
    expect(commitment(m, prep('bless'), a)).toBe('scene');
    expect(commitment(m, prep('emotion'), a)).toBe('scene');
    expect(commitment(m, prep('emotion'), { ...a, day: true })).toBe('day');
    expect(commitment(m, prep('stun'), a)).toBe('scene');
    expect(commitment({ ...m, castThisScene: ['stun'] }, prep('stun'), a)).toBe('day');
  });

  it('spends the Effort, and for the day only when the spell takes the day', () => {
    const { b, m } = setup();
    const kitOf = () => m.mage as MageKit;
    act(b, high, cast('bless', 'a'));
    expect(kitOf()).toMatchObject({ effort: 2, dayCommitted: 0, castThisScene: ['bless'] });
    m.mainUsed = false;
    act(b, s([1, 1, 1, 1]), cast('blast', 'g'));
    expect(kitOf()).toMatchObject({ effort: 1, dayCommitted: 1 });
    expect(b.log).toContain('Mox casts Blast at g.');
  });
});

describe('overcasting (6.1.3.3)', () => {
  // Blast at a level-3 mage: three d6, the foe's save, then the overcast d20 (Cast-1, Con 0, -2).
  const overcastWith = (d20: number, patch: Partial<Combatant> = {}) => {
    const { b, m } = setup(patch);
    act(b, s([1, 1, 1, 1, d20]), cast('blast', 'g', { overcast: true }));
    return { b, m };
  };

  it('costs no Effort, then rolls the table, -2 for a spell of the day', () => {
    const { b, m } = overcastWith(20);
    expect(m.mage).toMatchObject({ effort: 3, dayCommitted: 0 });
    expect(m.strain).toEqual({ taken: 1, room: 9 });
    expect(b.log.at(-1)).toBe(
      'Mox overcasts (19): Gain 1 System Strain, lose your next round’s Main Action.',
    );
    const scene = setup();
    act(scene.b, s([20]), cast('bless', 'a', { overcast: true }));
    expect(scene.b.log.at(-1)).toBe('Mox overcasts (21): Gain 1 System Strain.');
    expect(scene.m.spell.loseMain).toBe(false);
  });

  it('can kill outright or leave the mage dying', () => {
    expect(overcastWith(2).m.status).toBe('dead');
    const dying = overcastWith(4).m;
    expect(dying).toMatchObject({ status: 'mortal', hp: 0, mortalRounds: 0 });
  });

  it('leaves a mage in a Biostabilizing suit its one try (3.3.4)', () => {
    const biomonitor = { mod: 'm', bonus: 2, difficulty: 8, tried: false, rest: 60 };
    const { b, m } = setup({ biomonitor: { ...biomonitor } });
    act(b, s([1, 1, 1, 1, 4, 3, 3]), cast('blast', 'g', { overcast: true }));
    expect(m).toMatchObject({ status: 'stable', biomonitor: { tried: true } });
    const frail = setup({ biomonitor: { ...biomonitor }, frail: true });
    act(frail.b, s([1, 1, 1, 1, 4]), cast('blast', 'g', { overcast: true }));
    expect(frail.m).toMatchObject({ status: 'mortal', biomonitor: { tried: false } });
  });

  it('can knock the mage out for a minute, or for the fight past their Strain', () => {
    const { m } = overcastWith(8);
    expect(m).toMatchObject({ status: 'down', strain: { taken: 4 } });
    expect(m.spell.outUntil).toBe(11);
    const spent = overcastWith(8, { strain: { taken: 8, room: 2 } });
    expect(spent.m).toMatchObject({ status: 'down', hp: 1, strain: { taken: 10, room: 0 } });
    expect(spent.m.spell.outUntil).toBeNull();
    expect(spent.b.log).toContain('Mox passes out under the System Strain.');
  });

  it('can stun the mage or cost their next Main action', () => {
    expect(overcastWith(12).m.spell.skipTurn).toBe(true);
    expect(overcastWith(18).m.spell.loseMain).toBe(true);
  });
});
