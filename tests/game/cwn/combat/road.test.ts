import { describe, expect, it } from 'vitest';
import { act, whyNot } from '../../../../src/game/cwn/combat/actions.ts';
import { autoTurn, bestMount, playSide } from '../../../../src/game/cwn/combat/ai.ts';
import { aim, attack, hurt } from '../../../../src/game/cwn/combat/attack.ts';
import { beginTurn, checkWinner, startBattle } from '../../../../src/game/cwn/combat/round.ts';
import { board, ram, vehicleCombatant } from '../../../../src/game/cwn/combat/vehicles.ts';
import type { Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { vehicleStats } from '../../../../src/game/cwn/vehicles.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { cwn, rules } from '../fixture.ts';
import { battle, fighter, foe, nth, weapon } from './helpers.ts';

const car = (id: string, side: Combatant['side'] = 'party', patch: Partial<Combatant> = {}) => {
  const stats = vehicleStats(cwn, rules.vehicles, {
    model: 'car',
    fittings: [],
    weapons: ['rifle'],
  });
  return { ...vehicleCombatant(cwn, stats, ['rifle'], stats.hp, id, id, side), ...patch };
};

describe('vehicles as combatants (CWN 2.4.8, 3.9.3)', () => {
  it('carries the model’s numbers and its mounted guns', () => {
    const v = car('v');
    expect(v).toMatchObject({ kind: 'vehicle', hp: 30, maxHp: 30, armor: 6, rangedAc: 11 });
    expect(nth(v.weapons, 0)).toMatchObject({
      id: 'rifle',
      mounted: true,
      heavy: false,
      loaded: 6,
    });
    const stats = vehicleStats(cwn, rules.vehicles, { model: 'truck', fittings: [], weapons: [] });
    const hmg = vehicleCombatant(
      cwn,
      stats,
      ['hvy-machine-gun', 'mounted-autogun'],
      5,
      't',
      'T',
      'enemy',
    );
    expect(hmg.weapons.map((w) => w.heavy)).toEqual([true, true]);
    expect(hmg.hp).toBe(5);
  });

  it('boards people, the first at the wheel', () => {
    const v = car('v', 'party', { band: 'far' });
    const a = fighter('a');
    const c = fighter('c');
    board(v, [a, c]);
    expect([a.aboard, a.driving, a.band, c.driving]).toEqual(['v', true, 'far', false]);
  });
});

describe('ramming (CWN 2.4.8.4)', () => {
  it('needs the rammer to win the opposed check; then both take the other’s max HP less Armor', () => {
    const v = car('v');
    const t = car('t', 'enemy');
    const a = fighter('a', { skills: { drive: 1 } });
    const d = foe('d');
    board(v, [a]);
    board(t, [d]);
    const b = battle([v, a, t, d]);
    ram(b, scriptedRng([6, 6, 1, 1]), a, t);
    expect(b.log).toEqual(['a tries to ram t and misses.']);
    ram(b, scriptedRng([1, 1, 6, 6]), a, t);
    expect(b.log.at(-1)).toBe('a rams t!');
    expect([t.hp, v.hp]).toEqual([6, 6]);
  });

  it('lets a Ram Plate take half the rammer’s share, not the target’s', () => {
    const v = car('v', 'party', { ramPlate: true });
    const t = car('t', 'enemy', { ramPlate: true });
    const a = fighter('a');
    board(v, [a]);
    const b = battle([v, a, t]);
    ram(b, scriptedRng([1, 1]), a, t);
    expect([t.hp, v.hp]).toEqual([6, 18]);
  });

  it('always lands on a vehicle with no driver, and can wreck the rammer', () => {
    const v = car('v');
    const t = car('t', 'enemy');
    const a = fighter('a');
    board(v, [a]);
    const b = battle([v, a, t]);
    ram(b, scriptedRng([1, 1]), a, t);
    expect([t.hp, v.hp]).toEqual([6, 6]);
    t.hp = 30;
    // a's check, then a's Luck save against the wreck: half of 24 drops a.
    ram(b, scriptedRng([1, 1, 20]), a, t);
    expect([t.hp, v.status, a.status]).toEqual([6, 'destroyed', 'mortal']);
    expect(b.log).toContain('v is disabled.');
  });

  it('lets a foe on foot dodge the vehicle or take damage with Trauma', () => {
    const v = car('v');
    const d = fighter('d', { skills: { drive: 1 } });
    const t = foe('t', { hp: 110, maxHp: 110, soak: 3, evasionSave: 10 });
    board(v, [d]);
    const b = battle([v, d, t]);
    const order = { kind: 'ram', actor: d.id, target: t.id } as const;
    expect(whyNot(b, order)).toBeNull();
    act(b, scriptedRng([6, 6, 1, 1]), order);
    expect([t.hp, t.soak, v.hp]).toEqual([110, 3, 30]);
    beginTurn(b, 'party');
    act(b, scriptedRng([1, 1, 6, 6, 20]), order);
    expect([t.hp, t.soak, v.hp]).toEqual([110, 3, 30]);
    beginTurn(b, 'party');
    act(b, scriptedRng([1, 1, 6, 6, 1, 12]), order);
    expect([t.hp, t.soak, v.hp, t.traumatized]).toEqual([23, 0, 30, true]);
    beginTurn(b, 'party');
    act(b, scriptedRng([1, 1, 6, 6, 1, 1]), order);
    expect(t.status).toBe('dead');
  });

  it('uses Exert when trained and lets an untrained driver try to run over a ground machine', () => {
    const v = car('v');
    const d = fighter('d');
    const target = foe('t', { kind: 'machine', skills: { exert: 2 }, evasionSave: 10 });
    board(v, [d]);
    const b = battle([v, d, target]);
    ram(b, scriptedRng([4, 4, 5, 5]), d, target);
    expect(b.log.at(-1)).toBe('t gets clear of v.');
    target.skills = {};
    ram(b, scriptedRng([1, 1, 6, 6, 1, 1]), d, target);
    expect(target.status).toBe('destroyed');
  });
});

describe('wrecks (CWN 2.4.8.1, 2.4.8.2)', () => {
  it('leaves earlier wreck survivors behind and puts only the last crew on foot', () => {
    const first = car('first', 'enemy', { hp: 2 });
    const last = car('last', 'enemy', { hp: 2 });
    const driver = foe('driver');
    const passenger = foe('passenger');
    const survivor = foe('survivor');
    board(first, [driver, passenger]);
    board(last, [survivor]);
    const b = battle([first, last, driver, passenger, survivor]);
    hurt(b, scriptedRng([20, 20, 20, 20, 20, 20]), first, 2, false);
    expect([driver.status, passenger.status, survivor.aboard]).toEqual(['fled', 'fled', last.id]);
    hurt(b, scriptedRng([20, 20, 20]), last, 2, false);
    expect([driver.status, passenger.status, survivor.status, survivor.aboard]).toEqual([
      'fled',
      'fled',
      'up',
      null,
    ]);
  });

  const crash = (faces: number[], hp = 10) => {
    const v = car('v', 'enemy');
    const p = foe('p', { hp, maxHp: 10 });
    const q = foe('q', { status: 'dead', hp: 0 });
    board(v, [p, q]);
    const b = battle([v, p, q]);
    hurt(b, scriptedRng(faces), v, 30, false);
    return { b, p, q };
  };

  it('throws everyone out, hurt by the blow (halved on a Luck save), and crashes them', () => {
    const { b, p, q } = crash([20, 20, 20], 20);
    expect(b.log[0]).toBe('v is wrecked.');
    expect([p.aboard, p.driving, p.band, q.aboard]).toEqual([null, false, 'close', null]);
    expect(p.hp).toBe(5);
    expect(b.log.at(-1)).toBe('p crawls out of the wreck.');
  });

  it('half their max HP for one failed crash save, Mortally Wounded for two', () => {
    expect(crash([20, 1, 20], 20).p.hp).toBe(0);
    const one = crash([20, 20, 1], 30);
    expect(one.p.hp).toBe(10);
    expect(crash([20, 1, 1], 30).p.status).toBe('dead');
  });

  it('gives a Major Injury, no save, for two failed crash saves', () => {
    const v = car('v');
    const p = fighter('p', { hp: 30, maxHp: 30 });
    board(v, [p]);
    const b = battle([v, p]);
    // The wreck's Luck save, both crash saves failed, then the Major Injury table's 5.
    hurt(b, scriptedRng([20, 1, 1, 5]), v, 30, false);
    expect(p.status).toBe('mortal');
    expect(b.log).toContain('p is mortally wounded, with a major injury (gut-wound).');
  });

  it('spares those aboard a stalled or driverless vehicle the crash (2.4.8.2)', () => {
    for (const still of ['stalled', 'driverless'] as const) {
      const v = car('v');
      const p = fighter('p', { hp: 30, maxHp: 30 });
      board(v, [p]);
      if (still === 'driverless') p.driving = false;
      const b = battle([v, p]);
      if (still === 'stalled') v.spell.stalledUntil = b.round;
      // Only the wreck's Luck save is rolled.
      hurt(b, scriptedRng([20]), v, 30, false);
      expect([p.status, p.hp]).toEqual(['up', 15]);
    }
  });

  it('stops at the blow if it kills', () => {
    const { p } = crash([1], 10);
    expect(p.status).toBe('dead');
  });
});

describe('aboard a vehicle', () => {
  const road = () => {
    const v = car('v');
    const d = fighter('d', { skills: { drive: 2 } });
    const g = fighter('g', { gunnery: 3 });
    board(v, [d, g]);
    const t = car('t', 'enemy');
    const e = foe('e');
    board(t, [e]);
    const walker = foe('w');
    return { v, d, g, t, e, walker, b: battle([v, d, g, t, e, walker]) };
  };

  it('hides passengers, and slows window fire from a moving vehicle', () => {
    const { b, g, e, walker, t } = road();
    expect(aim(b, walker, weapon(), g)).toEqual({ ok: false, reason: 'inside a vehicle' });
    expect(aim(b, g, weapon(), walker)).toEqual({ ok: true, modifier: -4 });
    expect(aim(b, e, weapon({ mounted: true }), walker)).toEqual({ ok: true, modifier: 0 });
    t.immunity = 'heavy-only';
    expect(aim(b, g, weapon(), t)).toEqual({ ok: false, reason: 'that can’t hurt the vehicle' });
  });

  it('lets the crew act through the vehicle, and keeps the driver at the wheel', () => {
    const { b, v, d, g, t, walker } = road();
    beginTurn(b, 'party');
    expect(d.mainUsed).toBe(true);
    expect(whyNot(b, { kind: 'move', actor: v.id, toward: true })).toBe(
      'vehicles act through their crew',
    );
    expect(whyNot(b, { kind: 'move', actor: g.id, toward: true })).toBe(
      'not while aboard a vehicle',
    );
    expect(whyNot(b, { kind: 'attack', actor: d.id, weapon: 0, target: walker.id })).toBe(
      'the driver is busy driving',
    );
    expect(whyNot(b, { kind: 'fire-mount', actor: d.id, mount: 0, target: t.id })).toBe(
      'the driver is busy driving',
    );
    expect(whyNot(b, { kind: 'fire-mount', actor: g.id, mount: 1, target: t.id })).toBe(
      'no such gun',
    );
    expect(whyNot(b, { kind: 'fire-mount', actor: g.id, mount: 0, target: g.id })).toBe(
      'no such target',
    );
    expect(whyNot(b, { kind: 'fire-mount', actor: g.id, mount: 0, target: t.id })).toBeNull();
    expect(
      act(b, scriptedRng([1]), { kind: 'fire-mount', actor: g.id, mount: 0, target: t.id }),
    ).toBeNull();
    expect(b.log.at(-1)).toBe('g misses t with Rifle.');
    expect(nth(v.weapons, 0).loaded).toBe(5);
    expect(whyNot(b, { kind: 'fire-mount', actor: g.id, mount: 0, target: t.id })).toBe(
      'the Main action is spent',
    );
    g.mainUsed = false;
    expect(whyNot(b, { kind: 'fire-mount', actor: g.id, mount: 0, target: t.id })).toBe(
      'that gun has fired this turn',
    );
    nth(v.weapons, 0).range = { normal: 1, max: 1 };
    v.mountsFired = [];
    walker.band = 'far';
    expect(whyNot(b, { kind: 'fire-mount', actor: g.id, mount: 0, target: walker.id })).toBe(
      'out of range',
    );
  });

  it('rams only from the wheel, once a turn, and targets vehicles while the enemy still has one', () => {
    const { b, d, g, t, walker } = road();
    expect(whyNot(b, { kind: 'ram', actor: g.id, target: t.id })).toBe(
      'only the driver can do that',
    );
    expect(whyNot(b, { kind: 'ram', actor: d.id, target: walker.id })).toBe(
      'can’t run over this target',
    );
    expect(whyNot(b, { kind: 'ram', actor: d.id, target: t.id })).toBeNull();
    act(b, scriptedRng([1, 1, 1, 1]), { kind: 'ram', actor: d.id, target: t.id });
    expect(d.stunt).toBe(true);
    expect(whyNot(b, { kind: 'ram', actor: d.id, target: t.id })).toBe(
      'already pulled a stunt this turn',
    );
  });

  it('reloads mounted guns from a passenger’s rounds', () => {
    const { b, v, d, g, e } = road();
    const gun = nth(v.weapons, 0);
    expect(whyNot(b, { kind: 'reload-mount', actor: g.id, mount: 0 })).toBe('nothing to reload');
    expect(whyNot(b, { kind: 'reload-mount', actor: g.id, mount: 3 })).toBe('nothing to reload');
    gun.loaded = 1;
    expect(whyNot(b, { kind: 'reload-mount', actor: d.id, mount: 0 })).toBe(
      'the driver is busy driving',
    );
    g.spareRounds = 0;
    expect(whyNot(b, { kind: 'reload-mount', actor: g.id, mount: 0 })).toBe('no spare rounds');
    g.spareRounds = 3;
    act(b, createRng('x'), { kind: 'reload-mount', actor: g.id, mount: 0 });
    expect([gun.loaded, g.spareRounds]).toEqual([4, 0]);
    expect(b.log.at(-1)).toBe('g reloads v’s Rifle.');
    expect(whyNot(b, { kind: 'reload-mount', actor: g.id, mount: 0 })).toBe(
      'the Main action is spent',
    );
    b.turn = 'enemy';
    const t = b.combatants.find((c) => c.id === 't') as Combatant;
    nth(t.weapons, 0).loaded = 0;
    e.driving = false;
    act(b, createRng('x'), { kind: 'reload-mount', actor: e.id, mount: 0 });
    expect(nth(t.weapons, 0).loaded).toBe(6);
  });

  it('lets a passenger reload their own gun from their own rounds, as on foot', () => {
    const { b, d, g } = road();
    const reload = (actor: Combatant) => whyNot(b, { kind: 'reload', actor: actor.id, weapon: 0 });
    const gun = nth(g.weapons, 0);
    expect(reload(g)).toBe('nothing to reload');
    gun.loaded = 0;
    nth(d.weapons, 0).loaded = 0;
    expect([reload(g), reload(d)]).toEqual([null, 'the driver is busy driving']);
    g.spareRounds = 0;
    expect(reload(g)).toBe('no spare rounds');
    g.spareRounds = 3;
    act(b, createRng('x'), { kind: 'reload', actor: g.id, weapon: 0 });
    expect([gun.loaded, g.spareRounds, g.mainUsed, g.moveUsed]).toEqual([3, 0, true, false]);
  });

  it('keeps a quick reload quick aboard', () => {
    const { b, g } = road();
    const gun = nth(g.weapons, 0);
    Object.assign(gun, { quickReload: true, loaded: 0 });
    act(b, createRng('x'), { kind: 'reload', actor: g.id, weapon: 0 });
    expect([g.mainUsed, g.moveUsed]).toEqual([false, true]);
    Object.assign(g, { moveUsed: false, skills: { shoot: 1 } });
    gun.loaded = 0;
    act(b, createRng('x'), { kind: 'reload', actor: g.id, weapon: 0 });
    expect([g.mainUsed, g.moveUsed]).toEqual([false, false]);
  });

  it('has a passenger on auto reload their own gun when no mount is left to man', () => {
    const { b, v, g } = road();
    v.weapons = [];
    const gun = nth(g.weapons, 0);
    gun.loaded = 0;
    autoTurn(b, createRng('x'), g);
    expect([gun.loaded, g.spareRounds, g.mainUsed]).toEqual([8, 8, true]);
    expect(b.log).toEqual(['g reloads Heavy Pistol.']);
  });

  it('leaves a foe’s own empty gun empty aboard', () => {
    const { b, t, e } = road();
    t.weapons = [];
    e.driving = false;
    nth(e.weapons, 0).loaded = 0;
    b.turn = 'enemy';
    autoTurn(b, createRng('x'), e);
    expect(nth(e.weapons, 0).loaded).toBe(0);
  });

  it('lets people climb out with their Move action', () => {
    const { b, g, v } = road();
    expect(whyNot(b, { kind: 'bail-out', actor: g.id })).toBeNull();
    act(b, createRng('x'), { kind: 'bail-out', actor: g.id });
    expect([g.aboard, g.band, g.moveUsed]).toEqual([null, 'close', true]);
    expect(b.log.at(-1)).toBe('g climbs out of v.');
    expect(whyNot(b, { kind: 'bail-out', actor: g.id })).toBe('not aboard a vehicle');
    const d = b.combatants.find((c) => c.id === 'd') as Combatant;
    d.moveUsed = true;
    expect(whyNot(b, { kind: 'bail-out', actor: d.id })).toBe('the Move action is spent');
    v.status = 'destroyed';
    expect(whyNot(b, { kind: 'bail-out', actor: d.id })).toBe('not aboard a vehicle');
  });

  it('puts someone at the wheel when the driver falls; empty vehicles just sit', () => {
    const { b, d, g, t, e } = road();
    d.status = 'mortal';
    e.status = 'dead';
    beginTurn(b, 'party');
    expect([g.driving, g.mainUsed]).toEqual([true, true]);
    expect(b.log.at(-1)).toBe('g takes the wheel of v.');
    beginTurn(b, 'enemy');
    expect(t.mountsFired).toEqual([]);
  });

  it('puts drivers at the wheel from the first turn', () => {
    const { v, d } = road();
    const b = startBattle(createRng('init'), [v, d]);
    expect(d.mainUsed).toBe(b.first === 'party');
  });

  it('counts the people, not the vehicles, for the win', () => {
    const { b, e, walker } = road();
    e.status = 'dead';
    walker.status = 'dead';
    checkWinner(b);
    expect(b.winner).toBe('party');
  });
});

describe('hitting a vehicle (CWN 2.4.8, 2.4.8.3)', () => {
  it('takes Armor off the damage; a parked one is easier to hit', () => {
    const v = car('v', 'enemy');
    const a = fighter('a');
    const b = battle([a, v]);
    attack(b, scriptedRng([20, 8]), a, nth(a.weapons, 0), v);
    expect(b.log.at(-1)).toBe('a hits v with Heavy Pistol for 2 (6 stopped by armor).');
    expect(v.hp).toBe(28);
    v.armor = 0;
    attack(b, scriptedRng([20, 3]), a, nth(a.weapons, 0), v);
    expect(b.log.at(-1)).toBe('a hits v with Heavy Pistol for 3.');
    // 3.4.1.1: a burst's +2 damage counts against vehicles too.
    attack(b, scriptedRng([20, 3]), a, weapon({ burst: true }), v, { burst: true });
    expect(b.log.at(-1)).toBe('a hits v with Heavy Pistol for 5.');
  });

  it('keeps each hit and miss for the floating numbers, armor taken off', () => {
    const v = car('v', 'enemy');
    const a = fighter('a');
    const b = battle([a, v]);
    attack(b, scriptedRng([20, 8]), a, nth(a.weapons, 0), v);
    attack(b, scriptedRng([1]), a, nth(a.weapons, 0), v);
    expect(b.events).toEqual([
      { kind: 'hit', actor: 'a', target: 'v', amount: 2 },
      { kind: 'miss', actor: 'a', target: 'v', amount: 0 },
    ]);
  });

  it('keeps a hit its armor stops whole as turned', () => {
    const v = car('v', 'enemy');
    const a = fighter('a');
    const b = battle([a, v]);
    attack(b, scriptedRng([20, 3]), a, nth(a.weapons, 0), v);
    expect(v.hp).toBe(30);
    expect(b.events).toEqual([{ kind: 'turned', actor: 'a', target: 'v', amount: 0 }]);
  });

  it('suffers Traumatic Hits only from machine-breaking guns, which may be heavy', () => {
    const v = car('v', 'enemy', { traumaTarget: 1, immunity: 'heavy-only' });
    const a = fighter('a');
    const b = battle([a, v]);
    const gun = weapon({ heavy: true, vsMachines: true });
    expect(aim(b, a, weapon({ heavy: true }), v).ok).toBe(true);
    attack(b, scriptedRng([20, 4, 6]), a, gun, v);
    expect(b.log.at(-1)).toBe(
      'a hits v with Heavy Pistol, a Traumatic Hit, for 6 (6 stopped by armor).',
    );
  });
});

describe('playing a road fight', () => {
  it('rams with a vehicle no lighter than the target, and mans the guns', () => {
    const v = car('v', 'enemy');
    const d = foe('d', { skills: { drive: 2 } });
    const g = foe('g', { weapons: [] });
    board(v, [d, g]);
    const t = car('t', 'party');
    const p = fighter('p');
    board(t, [p]);
    const walker = fighter('w');
    const b = battle([v, d, g, t, p, walker], { turn: 'enemy' });
    beginTurn(b, 'enemy');
    expect(bestMount(b, g, v)?.kind).toBe('fire-mount');
    playSide(b, createRng('road-ai'));
    expect(b.log.some((l) => l.includes('ram'))).toBe(true);
    expect(nth(v.weapons, 0).loaded).toBe(5);
  });

  it('leaves heavier vehicles alone, reloads empty mounts, and has no shot when guns are spent', () => {
    const v = car('v', 'enemy');
    const d = foe('d');
    const g = foe('g', { weapons: [], spareRounds: null });
    board(v, [d, g]);
    const t = car('t', 'party', { maxHp: 99 });
    const b = battle([v, d, g, t], { turn: 'enemy' });
    beginTurn(b, 'enemy');
    autoTurn(b, createRng('x'), d);
    expect(b.log).toEqual([]);
    nth(v.weapons, 0).loaded = 0;
    expect(bestMount(b, g, v)).toBeNull();
    autoTurn(b, createRng('x'), g);
    expect(nth(v.weapons, 0).loaded).toBe(6);
    v.mountsFired = [0];
    expect(bestMount(b, g, v)).toBeNull();
  });

  it('shoots the vehicle when its crew is out of reach', () => {
    const t = car('t', 'enemy');
    const e = foe('e');
    board(t, [e]);
    const a = fighter('a');
    const b = battle([a, t, e]);
    attack(b, createRng('hit'), a, nth(a.weapons, 0), t);
    expect(b.log.length).toBe(1);
  });
});
