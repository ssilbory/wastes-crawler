import { describe, expect, it } from 'vitest';
import { act, whyNot, type Action } from '../../../../src/game/cwn/combat/actions.ts';
import { attack } from '../../../../src/game/cwn/combat/attack.ts';
import type { HeatCells, ShockBurst } from '../../../../src/game/cwn/combat/gear-kit.ts';
import type { CombatWeapon } from '../../../../src/game/cwn/combat/types.ts';
import { scriptedRng as s } from '../../../helpers/scripted-rng.ts';
import { battle, fighter, foe, knife, nth, weapon } from './helpers.ts';

// vendor/cwn-srd/ 3.4.5 Shock Burst and Thermal Charge.
const D6 = { count: 2, sides: 6, modifier: 0 };
const burst = (state: ShockBurst['state'] = 'ready'): ShockBurst => ({
  damage: { ...D6 },
  shock: 2,
  state,
});
const cells = (patch: Partial<HeatCells> = {}): HeatCells => ({
  mod: 'thermal-charge',
  damage: 2,
  shock: 2,
  toxin: 0,
  fights: 2,
  wait: 0,
  lit: false,
  rest: 60,
  ...patch,
});
const order = (kind: 'shock-burst' | 'thermal-charge', n = 0): Action => ({
  kind,
  actor: 'a',
  weapon: n,
});
const swing = (target = 't'): Action => ({ kind: 'attack', actor: 'a', weapon: 0, target });
const target = (patch = {}) =>
  foe('t', { band: 'melee', hp: 40, maxHp: 40, meleeAc: 15, rangedAc: 15, ...patch });

describe('Shock Burst (3.4.5)', () => {
  const armed = (w: CombatWeapon, patch = {}) => {
    const a = fighter('a', { band: 'melee', weapons: [w], ...patch });
    return { a, w, t: target() };
  };

  it('is armed On Turn, once a fight for each weapon', () => {
    const { a, w, t } = armed(knife({ shockBurst: burst() }), { mainUsed: true, moveUsed: true });
    a.weapons.push(weapon({ shockBurst: burst() }), weapon());
    const b = battle([a, t]);
    expect(act(b, s([]), order('shock-burst'))).toBeNull();
    expect(b.log).toEqual(['a charges Knife for a Shock Burst.']);
    expect([a.mainUsed, a.moveUsed]).toEqual([true, true]);
    expect(whyNot(b, order('shock-burst'))).toBe('already armed');
    attack(b, s([2]), a, w, t);
    expect(whyNot(b, order('shock-burst'))).toBe('used this fight');
    expect(whyNot(b, order('shock-burst', 1))).toBeNull();
    expect(whyNot(b, order('shock-burst', 2))).toBe('no Shock Burst on that');
    expect(whyNot(b, order('shock-burst', 9))).toBe('no Shock Burst on that');
  });

  it('costs no action, and waits for its own weapon', () => {
    const { a, t } = armed(knife({ shockBurst: burst() }));
    a.weapons.push(knife({ id: 'club' }));
    const b = battle([a, t]);
    act(b, s([]), order('shock-burst'));
    expect([a.mainUsed, a.moveUsed]).toEqual([false, false]);
    // A hit with the other: d20, 1d4, and the Trauma Die.
    attack(b, s([19, 1, 1]), a, nth(a.weapons, 1), t);
    expect(t.hp).toBe(39);
    expect(nth(a.weapons, 0).shockBurst?.state).toBe('armed');
  });

  it('adds 2d6 to the next hit, which a Traumatic Hit multiplies, and is gone', () => {
    const { a, w, t } = armed(knife({ shockBurst: burst('armed') }));
    const b = battle([a, t]);
    // d20, 2d6 of 4 and 5, 1d4 of 1, Trauma Die of 1.
    attack(b, s([19, 4, 5, 1, 1]), a, w, t);
    expect(t.hp).toBe(30);
    expect(b.log).toEqual(["a's Shock Burst goes off for 9 more.", 'a hits t with Knife for 10.']);
    attack(b, s([19, 1, 1]), a, w, t);
    expect(t.hp).toBe(29);
    w.shockBurst = burst('armed');
    attack(b, s([19, 1, 1, 1, 6]), a, w, t);
    expect(t.hp).toBe(20);
  });

  it('adds 2 Shock to a miss where Shock applies, and is gone either way', () => {
    const { a, w, t } = armed(knife({ shockBurst: burst('armed') }));
    const b = battle([a, t]);
    attack(b, s([2]), a, w, t);
    expect(t.hp).toBe(37);
    expect(b.log[0]).toBe("a's Shock Burst goes off.");
    attack(b, s([2]), a, w, t);
    expect(t.hp).toBe(36);
    w.shockBurst = burst('armed');
    t.meleeAc = 16;
    attack(b, s([2]), a, w, t);
    expect(t.hp).toBe(36);
    expect(w.shockBurst.state).toBe('spent');
  });

  it('adds no Shock to a hit, even one the target soaks', () => {
    const { a, w, t } = armed(knife({ shockBurst: burst('armed') }));
    t.soak = 20;
    attack(battle([a, t]), s([19, 1, 1, 1, 1]), a, w, t);
    expect(t.hp).toBe(39);
  });

  it('adds nothing to a gun’s miss', () => {
    const { a, w, t } = armed(weapon({ shockBurst: burst('armed'), range: null }));
    attack(battle([a, t]), s([2]), a, w, t);
    expect([t.hp, w.shockBurst?.state]).toEqual([40, 'spent']);
  });

  it('goes with the first of several attacks, and with a whole burst', () => {
    const { a, w, t } = armed(knife({ shockBurst: burst('armed') }), { attacksPerAction: 2 });
    act(battle([a, t]), s([19, 6, 6, 1, 1, 19, 1, 1]), swing());
    expect(t.hp).toBe(26);
    expect(w.shockBurst?.state).toBe('spent');
    const gun = armed(weapon({ shockBurst: burst('armed'), burst: true }), {
      band: 'close',
    });
    gun.t.band = 'close';
    act(battle([gun.a, gun.t]), s([19, 6, 6, 1, 1]), { ...swing(), burst: true } as Action);
    // 1d8 of 1, 2 for the burst, and 12.
    expect([gun.t.hp, gun.w.loaded]).toEqual([25, 5]);
  });

  it('works on a charge, and stays for an attack that can’t be made', () => {
    const { a, w, t } = armed(knife({ shockBurst: burst('armed') }), { band: 'close' });
    t.band = 'close';
    attack(battle([a, t]), s([]), a, w, t);
    expect(w.shockBurst?.state).toBe('armed');
    act(battle([a, t]), s([19, 6, 6, 1, 1]), {
      kind: 'charge',
      actor: 'a',
      weapon: 0,
      target: 't',
    });
    expect(t.hp).toBe(27);
  });

  it('works against drones and vehicles, its damage through their armor', () => {
    const { a, w } = armed(weapon({ shockBurst: burst('armed'), vsMachines: true, trauma: null }), {
      band: 'close',
    });
    const bot = target({ kind: 'drone', band: 'close' });
    attack(battle([a, bot]), s([19, 6, 6, 1]), a, w, bot);
    expect(bot.hp).toBe(27);
    const car = target({ kind: 'vehicle', band: 'close', armor: 5 });
    w.shockBurst = burst('armed');
    const b = battle([a, car]);
    attack(b, s([19, 6, 6, 1]), a, w, car);
    expect(car.hp).toBe(32);
    w.shockBurst = burst('armed');
    attack(b, s([2]), a, w, car);
    expect([car.hp, w.shockBurst.state]).toEqual([32, 'spent']);
  });

  it('is for a passenger aboard, not the driver', () => {
    const gun = weapon({ shockBurst: burst() });
    const a = fighter('a', { aboard: 'v', weapons: [gun] });
    const v = fighter('v', { kind: 'vehicle' });
    const t = target({ band: 'close' });
    const b = battle([v, a, t]);
    expect(act(b, s([]), order('shock-burst'))).toBeNull();
    act(b, s([19, 6, 6, 1, 1]), swing());
    expect(t.hp).toBe(27);
    a.driving = true;
    expect(whyNot(b, order('shock-burst'))).toBe('the driver is busy driving');
  });
});

describe('Thermal Charge (3.4.5)', () => {
  it('adds damage and Shock for the rest of the fight, for no action', () => {
    const w = knife({ heat: cells() });
    const a = fighter('a', { band: 'melee', weapons: [w, knife()] });
    const t = target();
    const b = battle([a, t]);
    expect(act(b, s([]), order('thermal-charge'))).toBeNull();
    expect(b.log).toEqual(['a lights the heat cells in Knife.']);
    expect([a.mainUsed, a.moveUsed]).toEqual([false, false]);
    attack(b, s([19, 1, 1]), a, w, t);
    expect(t.hp).toBe(37);
    attack(b, s([2]), a, w, t);
    expect(t.hp).toBe(34);
    expect(whyNot(b, order('thermal-charge'))).toBe('already lit');
    expect(whyNot(b, order('thermal-charge', 1))).toBe('no Thermal Charge on that');
    expect(whyNot(b, order('thermal-charge', 9))).toBe('no Thermal Charge on that');
  });

  it('can’t be lit while the cells cool, or by the driver', () => {
    const a = fighter('a', { weapons: [knife({ heat: cells({ fights: 0, wait: 35 }) })] });
    const b = battle([a, fighter('v', { kind: 'vehicle' }), target()]);
    expect(whyNot(b, order('thermal-charge'))).toBe('the cells are cooling (35 min)');
    Object.assign(a, { aboard: 'v', weapons: [knife({ heat: cells() })] });
    expect(whyNot(b, order('thermal-charge'))).toBeNull();
    a.driving = true;
    expect(whyNot(b, order('thermal-charge'))).toBe('the driver is busy driving');
  });

  it('leaves toxins what the cap has room for, and burns drones and vehicles too', () => {
    const w = knife({
      heat: cells({ toxin: 1 }),
      toxin: { damage: 2, shock: 2 },
      vsMachines: true,
    });
    const a = fighter('a', { band: 'melee', weapons: [w] });
    const bot = target({ id: 'bot', kind: 'drone' });
    const car = target({ id: 'car', kind: 'vehicle' });
    const t = target();
    const b = battle([a, t, bot, car]);
    act(b, s([]), order('thermal-charge'));
    expect(w.toxin).toEqual({ damage: 1, shock: 2 });
    attack(b, s([19, 4, 1]), a, w, t);
    attack(b, s([19, 1, 1]), a, w, bot);
    attack(b, s([19, 1, 1]), a, w, car);
    expect([t.hp, bot.hp, car.hp]).toEqual([33, 37, 37]);
  });
});
