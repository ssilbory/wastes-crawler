import { describe, expect, it } from 'vitest';
import { act, whyNot } from '../../../../src/game/cwn/combat/actions.ts';
import { autoTurn, finishTurn, playSide, settle } from '../../../../src/game/cwn/combat/ai.ts';
import { aim } from '../../../../src/game/cwn/combat/attack.ts';
import { endPrograms, heldAct, wardenTurn } from '../../../../src/game/cwn/combat/hacking.ts';
import { endTurn } from '../../../../src/game/cwn/combat/round.ts';
import type { Combatant, HackKit } from '../../../../src/game/cwn/combat/types.ts';
import { hackKit } from '../../../../src/game/cwn/hacking.ts';
import { scriptedThen } from '../../../helpers/scripted-rng.ts';
import type { Rng } from '../../../../src/rules/rng.ts';
import { cwn } from '../fixture.ts';
import { battle, fighter, foe, knife, nth, weapon } from './helpers.ts';
import { hacker } from '../net/helpers.ts';

const high: Rng = { next: () => 0.999, int: (_min, max) => max, state: () => [1, 2, 3, 4] };
const s = (faces: number[] = []) => scriptedThen(faces, high);

const KIT: HackKit = {
  cpu: 2,
  verbs: Object.fromEntries(
    ['glitch', 'deactivate', 'sabotage', 'hijack', 'blind', 'delude', 'unlock'].map((v) => [
      v,
      { name: v[0]?.toUpperCase() + v.slice(1), access: v === 'glitch' ? 0 : 1, checkMod: 0 },
    ]),
  ),
  program: 2,
  int: 0,
  penalty: -2,
  hacker: true,
};
const machine = (id: string, patch: Partial<Combatant> = {}) =>
  foe(id, { kind: 'machine', hackable: true, morale: null, ...patch });
const setup = () => {
  const h = fighter('h', { kit: KIT, level: 3 });
  const m = machine('m');
  const g = foe('g', { hp: 100, maxHp: 100 });
  const b = battle([h, m, g], { access: { h: 5 } });
  return { h, m, g, b };
};

describe('hacking machines in a fight (CWN 4.2.2, 4.3.4; Sam’s calls)', () => {
  it('needs a kit, an action, a drone Verb, a machine in reach, CPU, and Access', () => {
    const { b, m } = setup();
    const try_ = (patch: object) =>
      whyNot(b, { kind: 'hack', actor: 'h', verb: 'glitch', target: 'm', ...patch });
    expect(
      whyNot(battle([fighter('x'), m]), { kind: 'hack', actor: 'x', verb: 'glitch', target: 'm' }),
    ).toBe('no deck, link, and Drone program to hack with');
    expect(try_({ verb: 'unlock' })).toBe('load a Verb that works on a drone');
    expect(try_({ verb: 'kill' })).toBe('load a Verb that works on a drone');
    expect(try_({ target: 'g' })).toBe('no machine to hack there');
    m.band = 'far';
    expect(try_({})).toBe('out of wireless range');
    m.band = 'close';
    b.sabotaged = ['m'];
    expect(try_({ verb: 'sabotage' })).toBe('it’s been Sabotaged once already');
    b.programs = [1, 2].map(() => ({ hacker: 'h', verb: 'blind', target: 'x', until: null }));
    expect(try_({ verb: 'blind' })).toBe('no free CPU');
    b.programs = [];
    b.access = {};
    expect(try_({ verb: 'blind' })).toBe('not enough Access');
    expect(try_({})).toBeNull();
    nth(b.combatants, 0).mainUsed = true;
    expect(try_({})).toBe('the Main action is spent');
    expect(try_({ free: true })).toBeNull();
    nth(b.combatants, 0).freeHack = true;
    expect(try_({ free: true })).toBe('no free hacking action left');
  });

  it('glitches a machine offline for 2 + Program rounds, then it comes back', () => {
    const { b, m } = setup();
    expect(act(b, s([1, 1]), { kind: 'hack', actor: 'h', verb: 'glitch', target: 'm' })).toBeNull();
    expect(b.log.at(-1)).toBe("h's Glitch Drone bounces off m.");
    nth(b.combatants, 0).mainUsed = false;
    m.spot = 'enemy-1';
    act(b, s(), { kind: 'hack', actor: 'h', verb: 'glitch', target: 'm' });
    expect([m.status, m.glitchedUntil, b.programs.length]).toEqual(['disabled', 5, 1]);
    expect(m.spot).toBeUndefined();
    b.round = 5;
    endPrograms(b);
    expect(m.status).toBe('disabled');
    b.round = 6;
    endPrograms(b);
    expect([m.status, m.glitchedUntil, b.programs]).toEqual(['up', null, []]);
  });

  it('deactivates or sabotages for the fight, once a scene for Sabotage', () => {
    const { b, m } = setup();
    act(b, s(), { kind: 'hack', actor: 'h', verb: 'sabotage', target: 'm', free: true });
    expect([m.status, b.sabotaged, b.access.h, nth(b.combatants, 0).freeHack]).toEqual([
      'disabled',
      ['m'],
      4,
      true,
    ]);
    const n = machine('n');
    b.combatants.push(n);
    act(b, s(), { kind: 'hack', actor: 'h', verb: 'deactivate', target: 'n' });
    expect(n.status).toBe('disabled');
  });

  it('blinds (no ranged attacks; -4 AC and melee) and deludes (it fires at nothing)', () => {
    const { b, m, h } = setup();
    act(b, s(), { kind: 'hack', actor: 'h', verb: 'blind', target: 'm' });
    expect(aim(b, m, weapon(), h)).toEqual({ ok: false, reason: 'blinded' });
    h.band = 'melee';
    m.band = 'melee';
    expect(aim(b, m, knife(), h)).toEqual({ ok: true, modifier: -4 });
    expect(aim(b, h, knife(), m)).toEqual({ ok: true, modifier: 4 });
    expect(aim(b, h, weapon(), m)).toEqual({ ok: true, modifier: 4 - 4 });
    h.status = 'mortal';
    endPrograms(b);
    expect([m.blinded, b.programs]).toEqual([false, []]);
    const d = setup();
    act(d.b, s(), { kind: 'hack', actor: 'h', verb: 'delude', target: 'm' });
    d.b.turn = 'enemy';
    autoTurn(d.b, s(), d.m);
    expect(d.b.log.at(-1)).toBe('m fires at nothing.');
    d.h.status = 'mortal';
    settle(d.b, s());
    expect([d.m.deluded, d.b.programs]).toEqual([false, []]);
  });

  it('hijacks a machine: a free command now, then one a Main action, and it keeps at it', () => {
    const { b, m, g } = setup();
    m.weapons = [weapon({ hit: 20 })];
    m.spot = 'enemy-1';
    act(b, s(), { kind: 'hack', actor: 'h', verb: 'hijack', target: 'm', order: 'g' });
    // A spot is its side's: gone over, it holds none.
    expect(m.spot).toBeUndefined();
    expect([m.side, m.hijackedBy, m.order]).toEqual(['party', 'h', 'g']);
    expect(g.hp).toBeLessThan(100);
    expect(whyNot(b, { kind: 'command', actor: 'h', machine: 'm', target: 'g' })).toBe(
      'the Main action is spent',
    );
    nth(b.combatants, 0).mainUsed = false;
    expect(whyNot(b, { kind: 'command', actor: 'h', machine: 'x', target: 'g' })).toBe(
      'no machine of theirs to command',
    );
    expect(whyNot(b, { kind: 'command', actor: 'h', machine: 'm', target: 'h' })).toBe(
      'no such target',
    );
    const g2 = foe('g2', { hp: 100, maxHp: 100 });
    b.combatants.push(g2);
    expect(act(b, s(), { kind: 'command', actor: 'h', machine: 'm', target: 'g2' })).toBeNull();
    expect(b.log).toContain('h sends m at g2.');
    const hp = g2.hp;
    heldAct(b, s(), 'party');
    expect(g2.hp).toBeLessThan(hp);
    g2.status = 'dead';
    heldAct(b, s(), 'party');
    nth(b.combatants, 0).status = 'mortal';
    endPrograms(b);
    expect([m.side, m.hijackedBy, m.order]).toEqual(['enemy', null, null]);
    const bare = setup();
    act(bare.b, s(), { kind: 'hack', actor: 'h', verb: 'hijack', target: 'm' });
    expect(bare.m.order).toBeNull();
    heldAct(bare.b, s(), 'party');
  });

  it('spends Access it doesn’t have on a free Verb, and fires only the guns that reach', () => {
    const { b, m, g } = setup();
    m.weapons = [knife(), weapon({ hit: 20 })];
    act(b, s(), { kind: 'hack', actor: 'h', verb: 'hijack', target: 'm', order: 'g' });
    expect(g.hp).toBeLessThan(100);
    b.access = {};
    nth(b.combatants, 0).mainUsed = false;
    const n = machine('n');
    b.combatants.push(n);
    act(b, s(), { kind: 'hack', actor: 'h', verb: 'glitch', target: 'n' });
    expect(b.access.h).toBe(0);
  });

  it('hands a machine back to the crew when a foe holding it goes down', () => {
    const d = fighter('d', { kind: 'drone', hackable: true, side: 'enemy', hijackedBy: 'g' });
    const g = foe('g', { status: 'dead' });
    const b = battle([fighter('p'), d, g], {
      programs: [{ hacker: 'g', verb: 'hijack', target: 'd', until: null }],
    });
    endPrograms(b);
    expect([d.side, d.hijackedBy]).toEqual(['party', null]);
  });

  it('lets the held machine act at the end of the crew’s turn', () => {
    const { b, m, g } = setup();
    m.weapons = [weapon({ hit: 20 })];
    act(b, s(), { kind: 'hack', actor: 'h', verb: 'hijack', target: 'm', order: 'g' });
    const hp = g.hp;
    finishTurn(b, s());
    expect(g.hp).toBeLessThan(hp);
  });

  it('lets the Warden seize a crew drone, which then fights the crew; its pilot loses it', () => {
    const pilot = fighter('p', { level: 3, hp: 100, maxHp: 100 });
    const drone = fighter('d', {
      kind: 'drone',
      pilot: 'p',
      hackable: true,
      autonomous: true,
      weapons: [weapon({ hit: 20 })],
    });
    const b = battle([pilot, drone, foe('f')], { warden: { skill: 2, int: 1 }, turn: 'enemy' });
    wardenTurn(b, s([1, 1]), settle);
    expect(drone.side).toBe('party');
    wardenTurn(b, s(), settle);
    expect([drone.side, drone.hijackedBy]).toEqual(['enemy', 'warden']);
    expect(b.log).toContain('The Warden seizes d.');
    expect(pilot.hp).toBeLessThan(100);
    b.turn = 'party';
    expect(whyNot(b, { kind: 'drone-attack', actor: 'p', drone: 'd', target: 'f' })).toBe(
      'the drone isn’t answering',
    );
    wardenTurn(battle([pilot]), s(), settle);
    const unarmed = fighter('u', { kind: 'drone', hackable: true, weapons: [] });
    wardenTurn(battle([fighter('q'), unarmed], { warden: { skill: 2, int: 1 } }), s(), settle);
    expect(unarmed.hijackedBy).toBe('warden');
    wardenTurn(
      battle([fighter('x', { kind: 'drone', pilot: 'gone', hackable: true })], {
        warden: { skill: 0, int: 0 },
      }),
      s([1, 1]),
      settle,
    );
    b.turn = 'enemy';
    playSide(b, s());
    endTurn(b);
  });

  it('builds a kit from a deck, a link, and the Drone Subject', () => {
    expect(hackKit(cwn, hacker(), 1)).toBeNull();
    const kit = hackKit(cwn, hacker({ loaded: ['drone', 'glitch', 'unlock', 'stun'] }), 1);
    expect(kit).toMatchObject({ cpu: 4, program: 2, int: 1, penalty: -2, hacker: false });
    expect(Object.keys(kit?.verbs ?? {})).toEqual(['glitch', 'unlock']);
    const bare = hacker({ loaded: ['drone', 'defend'] });
    const untrained = hackKit(cwn, { ...bare, skills: {} }, 0);
    expect([untrained?.program, untrained?.verbs.defend?.checkMod]).toEqual([null, 0]);
    expect(hackKit(cwn, hacker({ loaded: ['drone'], cyber: [] }), 0)).toBeNull();
  });
});
