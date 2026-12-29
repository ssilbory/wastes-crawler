import { describe, expect, it } from 'vitest';
import {
  applySoak,
  cwnAttack,
  cwnHittingFaces,
  cwnHitDamage,
  cwnInitiative,
  cwnShockDamage,
  rollTrauma,
  type CwnHitInput,
  type CwnShockContext,
} from '../../../src/rules/cwn/combat.ts';
import { scriptedRng } from '../../helpers/scripted-rng.ts';

const d = (count: number, sides: number, modifier = 0) => ({ count, sides, modifier });
const open: CwnShockContext = { meleeAc: 13, immune: false, shieldNegates: false };

describe('cwnInitiative (CWN 2.4.2)', () => {
  it('rolls 1d8 plus the best Dex modifier', () => {
    expect(cwnInitiative(scriptedRng([5]), 2)).toBe(7);
  });
});

describe('cwnAttack (CWN 2.4.5)', () => {
  const base = { attackBonus: 1, attributeModifier: 1, skill: 1, targetAc: 15 };

  it('hits at or over the AC, with no natural-roll effects', () => {
    expect(cwnAttack(scriptedRng([12]), base)).toMatchObject({ score: 15, hit: true });
    expect(cwnAttack(scriptedRng([11]), base).hit).toBe(false);
    expect(cwnAttack(scriptedRng([20]), { ...base, targetAc: 40 }).hit).toBe(false);
    expect(cwnAttack(scriptedRng([1]), { ...base, targetAc: 2 }).hit).toBe(true);
  });

  it('takes -2 untrained and situational modifiers', () => {
    expect(cwnAttack(scriptedRng([10]), { ...base, skill: null }).score).toBe(10);
    expect(cwnAttack(scriptedRng([10]), { ...base, modifier: -4 }).score).toBe(9);
  });

  it('counts the faces that hit, for every total and AC, with nothing special at 1 or 20', () => {
    for (let targetAc = -5; targetAc <= 45; targetAc++)
      for (const skill of [null, 0, 2]) {
        const input = { ...base, skill, modifier: -1, targetAc };
        const faces = Array.from({ length: 20 }, (_, i) => cwnAttack(scriptedRng([i + 1]), input));
        expect(cwnHittingFaces(input)).toBe(faces.filter((r) => r.hit).length);
      }
  });
});

describe('rollTrauma (CWN 2.4.6.3)', () => {
  const shotgun = { die: d(1, 10), rating: 3 };

  it('is Traumatic at or over the Trauma Target, with any bonus', () => {
    expect(rollTrauma(scriptedRng([6]), shotgun, 6)).toEqual({ roll: 6, traumatic: true });
    expect(rollTrauma(scriptedRng([5]), shotgun, 6).traumatic).toBe(false);
    expect(rollTrauma(scriptedRng([5]), shotgun, 6, 1).traumatic).toBe(true);
  });
});

describe('cwnShockDamage (CWN 2.4.6.4)', () => {
  it('applies against a Melee AC at or below the rating, with Shock bonuses', () => {
    expect(cwnShockDamage({ damage: 2, maxAc: 13 }, 1, 0, open)).toBe(3);
    expect(cwnShockDamage({ damage: 2, maxAc: 13 }, 1, 2, { ...open, meleeAc: 14 })).toBe(0);
    expect(cwnShockDamage({ damage: 4, maxAc: null }, 0, 1, { ...open, meleeAc: 22 })).toBe(5);
  });

  it('is nothing without a rating, against immunity or a shield, and never negative', () => {
    expect(cwnShockDamage(null, 3, 0, open)).toBe(0);
    expect(cwnShockDamage({ damage: 2, maxAc: 15 }, 0, 0, { ...open, immune: true })).toBe(0);
    expect(cwnShockDamage({ damage: 2, maxAc: 15 }, 0, 0, { ...open, shieldNegates: true })).toBe(
      0,
    );
    expect(cwnShockDamage({ damage: 1, maxAc: 15 }, -2, 0, open)).toBe(0);
  });
});

describe('cwnHitDamage (CWN 2.4.6)', () => {
  const shotgun: CwnHitInput = {
    dice: d(3, 4),
    attributeModifier: 1,
    trauma: { die: d(1, 10), rating: 3 },
    traumaTarget: 6,
    nonLethal: false,
    shock: null,
  };

  it('multiplies the whole hit by the Trauma Rating on a Traumatic Hit (the SRD example)', () => {
    // 3d4 of 2+3+3, +1 Dex: 9, tripled to 27.
    expect(cwnHitDamage(scriptedRng([2, 3, 3, 7]), shotgun, open)).toEqual({
      damage: 27,
      shock: 0,
      traumatic: true,
      traumaRoll: 7,
    });
    expect(cwnHitDamage(scriptedRng([2, 3, 3, 5]), shotgun, open)).toMatchObject({
      damage: 9,
      traumatic: false,
    });
  });

  it('adds bonuses and Trauma Die bonuses', () => {
    const hit = cwnHitDamage(
      scriptedRng([1, 1, 1, 5]),
      { ...shotgun, bonus: 2, traumaBonus: 1 },
      open,
    );
    expect(hit).toEqual({ damage: 18, shock: 0, traumatic: true, traumaRoll: 6 });
  });

  it('rolls no Trauma Die for non-lethal hits or weapons without one', () => {
    expect(cwnHitDamage(scriptedRng([1, 1, 1]), { ...shotgun, nonLethal: true }, open)).toEqual({
      damage: 4,
      shock: 0,
      traumatic: false,
      traumaRoll: null,
    });
    expect(
      cwnHitDamage(scriptedRng([1, 1, 1]), { ...shotgun, trauma: null }, open).traumaRoll,
    ).toBe(null);
  });

  it('carries its Shock beside the damage, and never rolls below zero', () => {
    const knife: CwnHitInput = {
      dice: d(1, 4),
      attributeModifier: 0,
      shockBonus: 2,
      trauma: null,
      traumaTarget: 6,
      nonLethal: false,
      shock: { damage: 1, maxAc: 15 },
    };
    expect(cwnHitDamage(scriptedRng([1]), knife, open)).toMatchObject({ damage: 1, shock: 3 });
    expect(
      cwnHitDamage(scriptedRng([1]), { ...knife, shock: null, attributeModifier: -2 }, open).damage,
    ).toBe(0);
  });
});

describe('applySoak (CWN 2.4.6, 3.3.1)', () => {
  it('takes a hit off Soak first and passes the rest to hit points', () => {
    expect(applySoak({ damage: 7, shock: 0 }, 5)).toEqual({ toHp: 2, soakLeft: 0 });
    expect(applySoak({ damage: 3, shock: 0 }, 5)).toEqual({ toHp: 0, soakLeft: 2 });
    expect(applySoak({ damage: 4, shock: 0 }, 0)).toEqual({ toHp: 4, soakLeft: 0 });
  });

  it('lets Shock through Soak: a soaked hit still puts its Shock on hit points', () => {
    expect(applySoak({ damage: 3, shock: 2 }, 5)).toEqual({ toHp: 2, soakLeft: 2 });
    expect(applySoak({ damage: 6, shock: 2 }, 2)).toEqual({ toHp: 4, soakLeft: 0 });
  });
});
