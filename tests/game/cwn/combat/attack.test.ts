import { describe, expect, it } from 'vitest';
import { aim, attack, engaged, hurt } from '../../../../src/game/cwn/combat/attack.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { battle, fighter, foe, knife, weapon, nth } from './helpers.ts';

describe('aim (CWN 2.4.5.2, range bands)', () => {
  it('needs the melee band for melee weapons', () => {
    const a = fighter('a', { weapons: [knife()] });
    const t = foe('t');
    const b = battle([a, t]);
    expect(aim(b, a, knife(), t)).toEqual({ ok: false, reason: 'not in melee' });
    a.band = 'melee';
    t.band = 'melee';
    expect(aim(b, a, knife(), t)).toEqual({ ok: true, modifier: 0 });
  });

  it('reads magazines, range, and cover', () => {
    const a = fighter('a');
    const t = foe('t');
    const b = battle([a, t]);
    expect(aim(b, a, weapon({ loaded: 0 }), t)).toEqual({ ok: false, reason: 'empty' });
    expect(aim(b, a, weapon(), t)).toEqual({ ok: true, modifier: 0 });
    t.band = 'far';
    expect(aim(b, a, weapon(), t)).toEqual({ ok: true, modifier: -2 });
    expect(aim(b, a, weapon({ range: { normal: 10, max: 30 } }), t)).toEqual({
      ok: false,
      reason: 'out of range',
    });
    t.cover = true;
    expect(aim(b, a, weapon(), t)).toEqual({ ok: true, modifier: -4 });
    expect(aim(b, a, weapon({ range: null }), t)).toEqual({ ok: true, modifier: -2 });
  });

  it('penalizes guns in melee, stops two-handed ones, and spares Close Combatants’ pistols', () => {
    const a = fighter('a', { band: 'melee' });
    const t = foe('t', { band: 'melee', cover: true });
    const b = battle([a, t]);
    expect(engaged(b, a)).toBe(true);
    expect(aim(b, a, weapon(), t)).toEqual({ ok: true, modifier: -4 });
    expect(aim(b, a, weapon({ twoHanded: true }), t)).toEqual({
      ok: false,
      reason: 'two-handed guns can’t fire in melee',
    });
    a.pistolsInMelee = true;
    expect(aim(b, a, weapon(), t)).toEqual({ ok: true, modifier: 0 });
    t.status = 'dead';
    expect(engaged(b, a)).toBe(false);
  });
});

describe('attack (CWN 2.4.5, 2.4.6)', () => {
  it('misses, and spends a round', () => {
    const a = fighter('a');
    const t = foe('t', { rangedAc: 15 });
    const b = battle([a, t]);
    attack(b, scriptedRng([5]), a, nth(a.weapons, 0), t);
    expect(b.log).toEqual(['a misses t with Heavy Pistol.']);
    expect(nth(a.weapons, 0).loaded).toBe(7);
  });

  it('deals Shock on a melee miss, through Soak, unless armor shrugs it off', () => {
    const a = fighter('a', { band: 'melee' });
    const t = foe('t', { band: 'melee', meleeAc: 15, soak: 5 });
    const b = battle([a, t]);
    attack(b, scriptedRng([2]), a, knife({ shockBonus: 1 }), t);
    expect(t).toMatchObject({ hp: 8, soak: 5 });
    t.ignoresFirstShock = true;
    attack(b, scriptedRng([2]), a, knife(), t);
    expect(t.hp).toBe(8);
    expect(b.log[1]).toMatch(/shrugs off the Shock/);
    attack(b, scriptedRng([2]), a, knife(), t);
    expect(t.hp).toBe(7);
  });

  it('takes Soak first on a hit, and multiplies a Traumatic Hit', () => {
    const a = fighter('a');
    const t = foe('t', { soak: 3, hp: 30, maxHp: 30 });
    const b = battle([a, t]);
    // d20 15 hits; 1d8 of 4, Trauma Die 6 against 6: 12, 3 soaked.
    attack(b, scriptedRng([15, 4, 6]), a, nth(a.weapons, 0), t);
    expect(t).toMatchObject({ hp: 21, soak: 0, traumatized: true });
    expect(b.log[0]).toBe('a hits t with Heavy Pistol, a Traumatic Hit, for 9 (3 soaked).');
  });

  it('adds burst fire and charges, and counts total defense and a charging target', () => {
    const a = fighter('a');
    const t = foe('t', { rangedAc: 14, hp: 30, totalDefense: true, charging: true });
    const b = battle([a, t]);
    const smg = weapon({ burst: true, magazine: 20, loaded: 20 });
    // 11 + 1 + 2 = 14 against 14 + 2 - 2.
    attack(b, scriptedRng([11, 1, 1]), a, smg, t, { burst: true });
    expect(smg.loaded).toBe(17);
    expect(t.hp).toBe(27);
    attack(b, scriptedRng([11, 1, 1]), a, weapon(), t, { charge: true });
    expect(t.hp).toBe(26);
  });

  it('fires a mounted gun at someone on foot with its gunner’s bonus (CWN 3.9.3)', () => {
    const g = fighter('g', { gunnery: 3 });
    const t = foe('t', { rangedAc: 14, hp: 30, soak: 0 });
    const b = battle([g, t]);
    // 11 + 3 against 14; the mount's own +0 would miss.
    attack(b, scriptedRng([11, 1, 1]), g, weapon({ mounted: true, hit: 0 }), t);
    expect(t.hp).toBe(29);
  });

  it('fires a mounted gun at a vehicle with its gunner’s bonus too (CWN 3.9.3)', () => {
    const g = fighter('g', { gunnery: 3 });
    const car = foe('car', { kind: 'vehicle', rangedAc: 18, hp: 30, armor: 0 });
    const b = battle([g, car]);
    // 11 + 3 against the parked car's 18 - 4; the mount's own +0 would miss.
    attack(b, scriptedRng([11, 1, 1]), g, weapon({ mounted: true, hit: 0 }), car);
    expect(car.hp).toBe(29);
    g.gunnery = 0;
    attack(b, scriptedRng([11, 1, 1]), g, weapon({ mounted: true, hit: 3 }), car);
    expect(b.log.at(-1)).toBe('g misses car with Heavy Pistol.');
  });

  it('lets Dermal Armor shrug off a hit’s Shock floor', () => {
    const a = fighter('a', { band: 'melee' });
    const t = foe('t', { band: 'melee', ignoresFirstShock: true, hp: 30 });
    const b = battle([a, t]);
    attack(b, scriptedRng([15, 1, 1]), a, knife({ shock: { damage: 5, maxAc: null } }), t);
    expect(t).toMatchObject({ hp: 29, shockIgnoredThisRound: true });
  });

  it('keeps Dermal Armor’s Shock immunity through a hit its Shock floor doesn’t raise', () => {
    const a = fighter('a', { band: 'melee' });
    const t = foe('t', { band: 'melee', ignoresFirstShock: true, hp: 30, meleeAc: 10 });
    const b = battle([a, t]);
    const blade = knife({ shock: { damage: 2, maxAc: null } });
    // A hit for 4 is past the Shock of 2, so the miss after it is the round's first real Shock.
    attack(b, scriptedRng([15, 4, 1]), a, blade, t);
    expect(t).toMatchObject({ hp: 26, shockIgnoredThisRound: false });
    attack(b, scriptedRng([2]), a, blade, t);
    expect(t).toMatchObject({ hp: 26, shockIgnoredThisRound: true });
  });

  it('gives drones Traumatic Hits only from machine-breaking guns', () => {
    const a = fighter('a');
    const d = foe('d', { kind: 'drone', hp: 30 });
    const b = battle([a, d]);
    attack(b, scriptedRng([15, 4]), a, weapon(), d);
    expect(d.hp).toBe(26);
    attack(b, scriptedRng([15, 4, 6]), a, weapon({ vsMachines: true }), d);
    expect(d.hp).toBe(14);
  });
});

describe('blows kept for the floating numbers', () => {
  const blow = (kind: string, amount: number) => ({ kind, actor: 'a', target: 't', amount });

  it('records a miss, Shock on a miss, and Shock that armor shrugs off', () => {
    const a = fighter('a', { band: 'melee' });
    const t = foe('t', { band: 'melee', meleeAc: 15, rangedAc: 15, soak: 5 });
    // A battle begun before blows were kept starts its list on the first one.
    const b = battle([a, t]);
    expect(b.events).toBeUndefined();
    attack(b, scriptedRng([2]), a, knife({ shock: null }), t);
    attack(b, scriptedRng([2]), a, knife({ shockBonus: 1 }), t);
    t.ignoresFirstShock = true;
    attack(b, scriptedRng([2]), a, knife(), t);
    expect(b.events).toEqual([blow('miss', 0), blow('shock', 2), blow('turned', 0)]);
  });

  it('records a hit with the HP it took after Soak', () => {
    const a = fighter('a');
    const t = foe('t', { soak: 3, hp: 30, maxHp: 30 });
    const b = battle([a, t], { events: [] });
    attack(b, scriptedRng([15, 4, 6]), a, nth(a.weapons, 0), t);
    expect(b.events).toEqual([blow('hit', 9)]);
  });

  it('records a hit that Soak takes all of as turned', () => {
    const a = fighter('a');
    const t = foe('t', { soak: 30, hp: 30, maxHp: 30 });
    const b = battle([a, t], { events: [] });
    attack(b, scriptedRng([15, 4, 6]), a, nth(a.weapons, 0), t);
    expect(t).toMatchObject({ hp: 30, soak: 18 });
    expect(b.events).toEqual([blow('turned', 0)]);
  });

  it('records nothing when the weapon can’t reach', () => {
    const a = fighter('a');
    const t = foe('t');
    const b = battle([a, t], { events: [] });
    attack(b, scriptedRng([]), a, knife(), t);
    expect(b.events).toEqual([]);
  });
});

describe('falling (CWN 2.5.1, 2.5.6)', () => {
  it('knocks out, destroys, kills, or mortally wounds', () => {
    const b = battle([]);
    const down = fighter('down');
    hurt(b, scriptedRng([]), down, 20, true);
    expect(down.status).toBe('down');
    const drone = fighter('drone', { kind: 'drone' });
    hurt(b, scriptedRng([]), drone, 20, false);
    expect(drone.status).toBe('destroyed');
    const machine = foe('machine', { kind: 'machine' });
    hurt(b, scriptedRng([]), machine, 20, false);
    expect(machine.status).toBe('destroyed');
    const thug = foe('thug');
    hurt(b, scriptedRng([]), thug, 20, false);
    expect(thug.status).toBe('dead');
    const op = fighter('op', { cover: true });
    hurt(b, scriptedRng([]), op, 0, false);
    expect(op.status).toBe('up');
    hurt(b, scriptedRng([]), op, 20, false);
    expect(op).toMatchObject({ status: 'mortal', hp: 0, cover: false });
  });

  it('risks a Major Injury after a Traumatic Hit', () => {
    const b = battle([]);
    const saved = fighter('saved', { traumatized: true });
    hurt(b, scriptedRng([18]), saved, 20, false);
    expect(saved.status).toBe('mortal');
    const hurtOp = fighter('hurt', { traumatized: true });
    hurt(b, scriptedRng([3, 4]), hurtOp, 20, false);
    expect(hurtOp.status).toBe('mortal');
    expect(b.log.at(-1)).toMatch(/major injury \(eye-damage\)/);
    const dead = fighter('dead', { traumatized: true });
    hurt(b, scriptedRng([3, 1]), dead, 20, false);
    expect(dead.status).toBe('dead');
  });
});
