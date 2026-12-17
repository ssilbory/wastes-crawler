import { describe, expect, it } from 'vitest';
import type { FittedMod, ModRules } from '../../../src/data/schemas/cwn/index.ts';
import { cyberState } from '../../../src/game/cwn/cyber.ts';
import { droneStats } from '../../../src/game/cwn/drones.ts';
import { linkOf } from '../../../src/game/cwn/hacking.ts';
import {
  armorModEffects,
  cyberMods,
  droneModEffects,
  lapsed,
  needsNoUpkeep,
  stopped,
  targetingHit,
  weaponModEffects,
  workingCyber,
} from '../../../src/game/cwn/mod-effects.ts';
import { operatorSheet } from '../../../src/game/cwn/sheet.ts';
import { cwn, rules } from './fixture.ts';
import { operator } from './wastes/helpers.ts';

const mods = rules.mods;
const LAPSED = 1;
const WEEK = 7;
const scores = { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };

describe('fitted mods kept up and not (CWN 2.8.3)', () => {
  it('lapse after a day without upkeep, and stop the item after a week', () => {
    expect(lapsed({ id: 'customized' })).toBe(false);
    expect(lapsed({ id: 'customized', days: LAPSED })).toBe(true);
    expect(stopped()).toBe(false);
    expect(stopped([{ id: 'customized', days: WEEK - 1 }])).toBe(false);
    expect(stopped([{ id: 'customized' }, { id: 'sealed', days: WEEK }])).toBe(true);
  });

  it('leave only the cyber no week-lapsed mod has stopped working', () => {
    const o = {
      cyber: [
        { id: 'gunlink', complication: null, mods: [{ id: 'targeting-processor', days: WEEK }] },
        { id: 'cranial-jack', complication: null, mods: [{ id: 'low-maintenance' }] },
      ],
    };
    expect(workingCyber(o)).toEqual(['cranial-jack']);
    expect(targetingHit(mods, o)).toBe(0);
  });
});

describe('weapon mods (CWN 3.4.5)', () => {
  it('add working mods’ bonuses, the Gunlink ones only with a Gunlink or Cranial Jack', () => {
    const fitted = [{ id: 'autotargeting' }, { id: 'customized' }, { id: 'extended-mag' }];
    expect(weaponModEffects(mods, fitted, [])).toMatchObject({ hit: 1, magazineTimes: 2 });
    expect(weaponModEffects(mods, fitted, ['cranial-jack']).hit).toBe(2);
    expect(weaponModEffects(mods, [{ id: 'customized', days: LAPSED }], []).hit).toBe(0);
    expect(weaponModEffects(mods, [{ id: 'concealed' }], [])).toEqual({
      hit: 0,
      damage: 0,
      shock: 0,
      toxin: { damage: 0, shock: 0 },
      magazineTimes: 1,
      vsMachines: false,
      stun: false,
      shockBurst: null,
      heat: null,
    });
    expect(weaponModEffects(mods, undefined, [], 1).hit).toBe(1);
  });

  it('stop hit and damage at +3, toxins included, but not Shock, and pass penalties', () => {
    const all = [
      { id: 'autotargeting' },
      { id: 'customized' },
      { id: 'predictive-guidance' },
      { id: 'savage-impact' },
      { id: 'integral-toxins' },
    ];
    expect(weaponModEffects(mods, all, ['gunlink'], 1)).toMatchObject({
      hit: 3,
      damage: 2,
      shock: 2,
      toxin: { damage: 1, shock: 2 },
    });
    expect(weaponModEffects(mods, [{ id: 'stun-rounds' }], [])).toMatchObject({
      damage: -2,
      stun: true,
    });
  });

  it('give Heavy Sabot’s Traumatic Hits, and a Shock Burst ready outside the cap', () => {
    const fx = weaponModEffects(mods, [{ id: 'heavy-sabot' }, { id: 'shock-burst' }], []);
    expect(fx).toMatchObject({
      vsMachines: true,
      damage: 0,
      shockBurst: { damage: { count: 2, sides: 6, modifier: 0 }, shock: 2, state: 'ready' },
    });
  });

  it('give Thermal Charge what the cap leaves, its Shock in full, and the fights left', () => {
    const heat = (fitted: FittedMod[], cyber: string[] = []) =>
      weaponModEffects(mods, fitted, cyber).heat;
    const cells = { id: 'thermal-charge' };
    expect(heat([cells])).toEqual({
      mod: 'thermal-charge',
      damage: 2,
      shock: 2,
      toxin: 0,
      fights: 2,
      wait: 0,
      lit: false,
      rest: 60,
    });
    const savage = { id: 'savage-impact' };
    const guided = { id: 'predictive-guidance' };
    const toxins = { id: 'integral-toxins' };
    expect(heat([savage, guided, cells], ['gunlink'])).toMatchObject({ damage: 1, shock: 2 });
    expect(heat([cells, toxins])).toMatchObject({ damage: 2, toxin: 1 });
    expect(heat([savage, cells, toxins])).toMatchObject({ damage: 2, toxin: 0 });
    expect(heat([{ ...cells, used: { times: 1, minutes: 30 } }])).toMatchObject({
      fights: 1,
      wait: 30,
    });
    expect(heat([{ ...cells, days: LAPSED }])).toBeNull();
  });
});

describe('armor, drone, and cyber mods (CWN 3.3.4, 3.6.6, 3.8.2)', () => {
  it('add AC, Soak, and Trauma Target; a week unkept stops the suit', () => {
    const fitted = [
      { id: 'customized' },
      { id: 'absorption-pads' },
      { id: 'trauma-dampers' },
      { id: 'active-response' },
      { id: 'biostabilizing' },
    ];
    expect(armorModEffects(mods, fitted)).toEqual({
      ac: 1,
      soak: 10,
      traumaTarget: 1,
      stopped: false,
      biomonitor: { mod: 'biostabilizing', bonus: 2, difficulty: 8, tried: false, rest: 60 },
    });
    expect(armorModEffects(mods).stopped).toBe(false);
    expect(armorModEffects(mods, [{ id: 'customized', days: WEEK }])).toMatchObject({
      ac: 0,
      stopped: true,
    });
  });

  it('change a drone’s Move, AC, and hit points', () => {
    const fx = droneModEffects(mods, [
      { id: 'boosted-engine' },
      { id: 'heavy-plating' },
      { id: 'redundant-systems' },
    ]);
    expect(fx).toEqual({
      move: 5,
      ac: 2,
      hpPercent: 25,
      grounded: false,
    });
    const drone = cwn.drones[0] as (typeof cwn.drones)[number];
    const plain = droneStats(cwn, rules.drones, { model: drone.id, fittings: [], weapons: [] });
    const modded = droneStats(
      cwn,
      rules.drones,
      { model: drone.id, fittings: [], weapons: [] },
      fx,
    );
    expect(modded).toMatchObject({
      ac: plain.ac + 2,
      hp: plain.hp + Math.ceil(plain.hp / 4),
      move: { meters: drone.move.meters + 5 },
      grounded: false,
    });
    const slow = { ...fx, move: -1000, grounded: true };
    expect(
      droneStats(cwn, rules.drones, { model: drone.id, fittings: [], weapons: [] }, slow),
    ).toMatchObject({ move: { meters: 1 }, grounded: true });
    expect(droneModEffects(mods, [{ id: 'heavy-plating', days: WEEK }]).grounded).toBe(true);
  });

  it('give cyber mods only with the rules, and Low Maintenance while it works', () => {
    expect(cyberMods(null, [{ id: 'hardened-weave' }])).toEqual([]);
    expect(needsNoUpkeep(mods, [{ id: 'low-maintenance' }])).toBe(true);
    expect(needsNoUpkeep(mods, [{ id: 'low-maintenance', days: LAPSED }])).toBe(false);
    expect(needsNoUpkeep(mods)).toBe(false);
  });

  it('harden Dermal Armor, ease a demanding system’s Strain, and switch off stopped systems', () => {
    const state = (installed: Parameters<typeof cyberState>[2], r: ModRules | null = mods) =>
      cyberState(cwn, rules.cyber, installed, [], scores, undefined, r);
    const dermal = { id: 'dermal-armor-i', complication: null };
    expect(state([dermal]).baseAc).toBe(16);
    expect(state([{ ...dermal, mods: [{ id: 'hardened-weave' }] }]).baseAc).toBe(18);
    expect(state([{ ...dermal, mods: [{ id: 'hardened-weave' }] }], null).baseAc).toBe(16);
    const off = state([{ ...dermal, mods: [{ id: 'hardened-weave', days: WEEK }] }]);
    expect(off).toMatchObject({ baseAc: null, traumaTarget: 0, strain: state([dermal]).strain });
    const demanding = cwn.cyberware.find((c) => c.strain >= 2) as (typeof cwn.cyberware)[number];
    const plain = state([{ id: demanding.id, complication: null }]).strain;
    const eased = state([
      { id: demanding.id, complication: null, mods: [{ id: 'tailored-interface' }] },
    ]).strain;
    expect(eased).toBe(plain - 1);
  });

  it('let a stopped Cranial Jack no longer jack in, and a stopped suit give no AC', () => {
    const jack = { id: 'cranial-jack', complication: null };
    expect(linkOf(operator('a', { cyber: [jack] }))).toBe('cranial-jack');
    expect(
      linkOf(operator('a', { cyber: [{ ...jack, mods: [{ id: 'firewalled', days: WEEK }] }] })),
    ).toBeNull();
    const suit = {
      kind: 'armor' as const,
      id: 'street-leathers',
      quantity: 1,
      serial: 's1',
      mods: [{ id: 'customized' }, { id: 'absorption-pads' }],
    };
    const o = operator('a', { inventory: [suit], worn: 'street-leathers', wornSerial: 's1' });
    const plain = operatorSheet(cwn, rules, { ...o, inventory: [{ ...suit, mods: [] }] }).numbers;
    const modded = operatorSheet(cwn, rules, o).numbers;
    expect(modded.rangedAc - plain.rangedAc).toBe(1);
    expect(modded.meleeAc - plain.meleeAc).toBe(1);
    expect(modded.soak - plain.soak).toBe(5);
    const week = { ...suit, mods: [{ id: 'customized', days: WEEK }] };
    const off = operatorSheet(cwn, rules, { ...o, inventory: [week] }).numbers;
    expect(off.soak).toBe(0);
    expect(off.rangedAc).toBeLessThan(plain.rangedAc);
    const tough = { ...suit, mods: [{ id: 'active-response' }] };
    expect(operatorSheet(cwn, rules, { ...o, inventory: [tough] }).numbers.traumaTarget).toBe(
      plain.traumaTarget + 1,
    );
  });
});
