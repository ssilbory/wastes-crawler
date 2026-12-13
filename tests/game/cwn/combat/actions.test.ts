import { describe, expect, it } from 'vitest';
import { act, whyNot, type Action } from '../../../../src/game/cwn/combat/actions.ts';
import { attack } from '../../../../src/game/cwn/combat/attack.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { battle, fighter, foe, knife, weapon, nth } from './helpers.ts';

const setup = () => {
  const a = fighter('a', { weapons: [weapon(), knife()] });
  const t = foe('t', { weapons: [knife()] });
  return { a, t, b: battle([a, t]) };
};

describe('whyNot (CWN 2.4.3, 2.4.4)', () => {
  it('checks who can act, and when', () => {
    const { a, t, b } = setup();
    const move = (actor: string): Action => ({ kind: 'move', actor, toward: true });
    expect(whyNot(b, move('nope'))).toBe('that combatant can’t act');
    expect(whyNot(b, move('t'))).toBe('it isn’t their turn');
    const d = fighter('d', { kind: 'drone' });
    b.combatants.push(d);
    expect(whyNot(b, move('d'))).toBe('drones act through their pilot');
    a.mainUsed = true;
    expect(whyNot(b, { kind: 'withdraw', actor: 'a' })).toBe('the Main action is spent');
    a.mainUsed = false;
    b.winner = 'party';
    expect(whyNot(b, move('a'))).toBe('it isn’t their turn');
    expect(t.status).toBe('up');
  });

  it('checks attacks and charges', () => {
    const { a, t, b } = setup();
    expect(whyNot(b, { kind: 'attack', actor: 'a', weapon: 9, target: 't' })).toBe(
      'no such target',
    );
    expect(whyNot(b, { kind: 'attack', actor: 'a', weapon: 0, target: 'a' })).toBe(
      'no such target',
    );
    expect(whyNot(b, { kind: 'attack', actor: 'a', weapon: 1, target: 't' })).toBe('not in melee');
    expect(whyNot(b, { kind: 'attack', actor: 'a', weapon: 0, target: 't', burst: true })).toBe(
      'can’t fire a burst',
    );
    a.weapons.push(weapon({ burst: true, loaded: 2 }));
    expect(whyNot(b, { kind: 'attack', actor: 'a', weapon: 2, target: 't', burst: true })).toBe(
      'can’t fire a burst',
    );
    expect(whyNot(b, { kind: 'attack', actor: 'a', weapon: 0, target: 't' })).toBeNull();
    expect(whyNot(b, { kind: 'charge', actor: 'a', weapon: 0, target: 't' })).toBe(
      'charge from close range with a melee weapon',
    );
    // A charge goes from close to melee, reaching a foe in either band (Range bands).
    expect(whyNot(b, { kind: 'charge', actor: 'a', weapon: 1, target: 't' })).toBeNull();
    t.band = 'melee';
    expect(whyNot(b, { kind: 'charge', actor: 'a', weapon: 1, target: 't' })).toBeNull();
    t.band = 'far';
    expect(whyNot(b, { kind: 'charge', actor: 'a', weapon: 1, target: 't' })).toBe(
      'out of a charge’s reach',
    );
    t.band = 'close';
    a.moveUsed = true;
    expect(whyNot(b, { kind: 'charge', actor: 'a', weapon: 1, target: 't' })).toBe(
      'a charge needs the Move action too',
    );
    t.status = 'dead';
    expect(whyNot(b, { kind: 'attack', actor: 'a', weapon: 0, target: 't' })).toBe(
      'no such target',
    );
  });

  it('checks moving, cover, withdrawing, and total defense', () => {
    const { a, b } = setup();
    expect(whyNot(b, { kind: 'move', actor: 'a', toward: false })).toBeNull();
    a.band = 'far';
    expect(whyNot(b, { kind: 'move', actor: 'a', toward: false })).toBe(
      'can’t move further that way',
    );
    a.moveUsed = true;
    a.mainUsed = true;
    expect(whyNot(b, { kind: 'move', actor: 'a', toward: true })).toBe(
      'no action left to move with',
    );
    expect(whyNot(b, { kind: 'cover', actor: 'a' })).toBe('the Move action is spent');
    a.moveUsed = false;
    a.mainUsed = false;
    expect(whyNot(b, { kind: 'cover', actor: 'a' })).toBeNull();
    a.cover = true;
    expect(whyNot(b, { kind: 'cover', actor: 'a' })).toBe('already in cover');
    a.band = 'melee';
    expect(whyNot(b, { kind: 'cover', actor: 'a' })).toBe('no cover in melee');
    expect(whyNot(b, { kind: 'withdraw', actor: 'a' })).toBe('not in melee');
    expect(whyNot(b, { kind: 'total-defense', actor: 'a' })).toBeNull();
  });

  it('checks reloads', () => {
    const { a, b } = setup();
    const r = (weapon: number) => whyNot(b, { kind: 'reload', actor: 'a', weapon });
    expect(r(0)).toBe('nothing to reload');
    expect(r(1)).toBe('nothing to reload');
    nth(a.weapons, 0).loaded = 2;
    expect(r(0)).toBeNull();
    a.mainUsed = true;
    expect(r(0)).toBe('the Main action is spent');
    nth(a.weapons, 0).quickReload = true;
    expect(r(0)).toBeNull();
    a.moveUsed = true;
    expect(r(0)).toBe('the Move action is spent');
    a.skills = { shoot: 1 };
    expect(r(0)).toBeNull();
    a.spareRounds = 0;
    expect(r(0)).toBe('no spare rounds');
  });

  it('checks first aid and drones', () => {
    const { a, t, b } = setup();
    expect(whyNot(b, { kind: 'first-aid', actor: 'a', target: 't' })).toBe('no one to stabilize');
    const d = fighter('d', { kind: 'drone', pilot: 'a', weapons: [weapon()] });
    b.combatants.push(d);
    const da = (target: string): Action => ({
      kind: 'drone-attack',
      actor: 'a',
      drone: 'd',
      target,
    });
    expect(whyNot(b, { kind: 'drone-attack', actor: 'a', drone: 'x', target: 't' })).toBe(
      'no such drone',
    );
    expect(whyNot(b, da('a'))).toBe('no such target');
    expect(whyNot(b, da('t'))).toBeNull();
    d.weapons = [];
    expect(whyNot(b, da('t'))).toBe('the drone has no gun that reaches');
    expect(whyNot(b, { kind: 'drone-move', actor: 'a', drone: 'd', toward: true })).toBeNull();
    d.band = 'melee';
    d.band = 'far';
    expect(whyNot(b, { kind: 'drone-move', actor: 'a', drone: 'd', toward: false })).toBe(
      'can’t move further that way',
    );
    d.band = 'melee';
    expect(whyNot(b, { kind: 'drone-move', actor: 'a', drone: 'd', toward: true })).toBe(
      'can’t move further that way',
    );
    a.moveUsed = true;
    expect(whyNot(b, { kind: 'drone-move', actor: 'a', drone: 'd', toward: false })).toBe(
      'the Move action is spent',
    );
    expect(t.side).toBe('enemy');
  });
});

describe('act (CWN 2.4.4)', () => {
  it('refuses an illegal action', () => {
    const { b } = setup();
    expect(act(b, scriptedRng([]), { kind: 'withdraw', actor: 'a' })).toBe('not in melee');
  });

  it('attacks as many times as the stat line says, while the target stands', () => {
    const a = fighter('a', { attacksPerAction: 2 });
    const t = foe('t', { hp: 30 });
    const b = battle([a, t]);
    act(b, scriptedRng([2, 2]), { kind: 'attack', actor: 'a', weapon: 0, target: 't' });
    expect(b.log).toHaveLength(2);
    expect(a.mainUsed).toBe(true);
  });

  it('charges into melee', () => {
    const { a, t, b } = setup();
    a.cover = true;
    t.cover = true;
    act(b, scriptedRng([1]), { kind: 'charge', actor: 'a', weapon: 1, target: 't' });
    expect(a).toMatchObject({
      band: 'melee',
      cover: false,
      charging: true,
      mainUsed: true,
      moveUsed: true,
    });
    // The foe charged from the close band is pulled into melee, as an engaging foe pulls prey.
    expect(t).toMatchObject({ band: 'melee', cover: false });
    expect(b.log.at(-1)).toBe('a misses t but deals 1 Shock.');
  });

  it('won’t charge what the weapon can’t touch (CWN 6.2.7), and never swings a blocked attack', () => {
    const { a, t, b } = setup();
    t.spirit = { form: 'spirit', powers: [] } as unknown as NonNullable<typeof t.spirit>;
    expect(whyNot(b, { kind: 'charge', actor: 'a', weapon: 1, target: 't' })).toBe(
      'only bare hands touch a spirit form',
    );
    const before = { hp: t.hp, log: b.log.length };
    attack(b, scriptedRng([]), a, nth(a.weapons, 1), t, { charge: true });
    expect({ hp: t.hp, log: b.log.length }).toEqual(before);
  });

  it('moves, twice using the Main action, and draws free attacks leaving melee', () => {
    const { a, t, b } = setup();
    act(b, scriptedRng([]), { kind: 'move', actor: 'a', toward: true });
    act(b, scriptedRng([]), { kind: 'move', actor: 'a', toward: false });
    expect(a).toMatchObject({ band: 'close', moveUsed: true, mainUsed: true });
    a.band = 'melee';
    t.band = 'melee';
    a.moveUsed = false;
    act(b, scriptedRng([2]), { kind: 'move', actor: 'a', toward: false });
    expect(b.log).toContain('t strikes at a as they pull back.');
    expect(a.band).toBe('close');
  });

  it('withdraws without a free attack, and a fall stops the retreat', () => {
    const { a, t, b } = setup();
    a.band = 'melee';
    t.band = 'melee';
    act(b, scriptedRng([]), { kind: 'withdraw', actor: 'a' });
    act(b, scriptedRng([]), { kind: 'move', actor: 'a', toward: false });
    expect(a.band).toBe('close');
    const c = fighter('c', { band: 'melee', hp: 1 });
    b.combatants.push(c);
    t.weapons = [knife({ hit: 20 })];
    act(b, scriptedRng([5, 4, 1]), { kind: 'move', actor: 'c', toward: false });
    expect(c).toMatchObject({ band: 'melee', status: 'mortal' });
  });

  it('leaves melee freely when no foe there has a blade', () => {
    const { a, t, b } = setup();
    a.band = 'melee';
    t.band = 'melee';
    t.weapons = [weapon()];
    act(b, scriptedRng([]), { kind: 'move', actor: 'a', toward: false });
    expect(b.log).toEqual(['a moves back to close range.']);
  });

  it('takes cover and goes on total defense', () => {
    const { a, b } = setup();
    act(b, scriptedRng([]), { kind: 'cover', actor: 'a' });
    act(b, scriptedRng([]), { kind: 'total-defense', actor: 'a' });
    expect(a).toMatchObject({ cover: true, totalDefense: true, moveUsed: true, mainUsed: true });
  });

  it('reloads from spare rounds, with the right action', () => {
    const { a, b } = setup();
    const gun = nth(a.weapons, 0);
    gun.loaded = 0;
    a.spareRounds = 5;
    act(b, scriptedRng([]), { kind: 'reload', actor: 'a', weapon: 0 });
    expect(gun.loaded).toBe(5);
    expect(a).toMatchObject({ spareRounds: 0, mainUsed: true });
    const bow = fighter('bow', {
      weapons: [weapon({ quickReload: true, magazine: 1, loaded: 0 })],
    });
    const archer = fighter('archer', {
      skills: { shoot: 1 },
      weapons: [weapon({ quickReload: true, magazine: 1, loaded: 0 })],
    });
    const npc = foe('npc', { weapons: [weapon({ loaded: 1 })] });
    const b2 = battle([bow, archer, npc]);
    act(b2, scriptedRng([]), { kind: 'reload', actor: 'bow', weapon: 0 });
    act(b2, scriptedRng([]), { kind: 'reload', actor: 'archer', weapon: 0 });
    expect(bow).toMatchObject({ moveUsed: true, mainUsed: false });
    expect(archer).toMatchObject({ moveUsed: false, mainUsed: false });
    b2.turn = 'enemy';
    act(b2, scriptedRng([]), { kind: 'reload', actor: 'npc', weapon: 0 });
    expect(nth(npc.weapons, 0).loaded).toBe(8);
  });

  it('stabilizes the dying with a Heal check', () => {
    const { a, b } = setup();
    const down = fighter('down', { status: 'mortal', mortalRounds: 1 });
    b.combatants.push(down);
    a.skills = { heal: 1 };
    act(b, scriptedRng([3, 3]), { kind: 'first-aid', actor: 'a', target: 'down' });
    expect(down.status).toBe('mortal');
    a.mainUsed = false;
    act(b, scriptedRng([4, 4]), { kind: 'first-aid', actor: 'a', target: 'down' });
    expect(down.status).toBe('stable');
    expect(b.log).toEqual(['a fails to stabilize down.', 'a stabilizes down.']);
    const other = fighter('other', { status: 'mortal' });
    const medic = fighter('medic', { hasMedkit: false });
    const b2 = battle([medic, other]);
    // Untrained: 2d6 of 12 - 1 against 8 + 2 without a medkit.
    act(b2, scriptedRng([6, 6]), { kind: 'first-aid', actor: 'medic', target: 'other' });
    expect(other.status).toBe('stable');
  });

  it('flies a drone: every gun that reaches fires, and it moves on the pilot’s Move', () => {
    const { t, b } = setup();
    t.hp = 50;
    const d = fighter('d', {
      kind: 'drone',
      pilot: 'a',
      weapons: [weapon(), weapon({ range: { normal: 1, max: 2 } })],
    });
    b.combatants.push(d);
    act(b, scriptedRng([2]), { kind: 'drone-attack', actor: 'a', drone: 'd', target: 't' });
    expect(b.log).toEqual(['d misses t with Heavy Pistol.']);
    act(b, scriptedRng([]), { kind: 'drone-move', actor: 'a', drone: 'd', toward: true });
    expect(d.band).toBe('melee');
  });
});
