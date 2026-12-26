import { describe, expect, it } from 'vitest';
import { act, type Action } from '../../../../src/game/cwn/combat/actions.ts';
import { attackOdds, type AttackOdds } from '../../../../src/game/cwn/combat/odds.ts';
import { exactly } from './exact.ts';
import { battle, fighter, foe, knife, nth, weapon } from './helpers.ts';
import { agree, graced, melee, precog, spiritTraits, undead, weigh } from './odds-helpers.ts';

describe('hit chances (CWN 2.4.5)', () => {
  it('counts the d20 faces that reach the AC', () => {
    expect(weigh({}, weapon({ hit: 1 })).hit).toBeCloseTo(0.45);
    expect(weigh({}, weapon({ hit: 12 })).hit).toBe(1);
    expect(weigh({}, weapon({ hit: 40 })).hit).toBe(1);
    expect(weigh({}, weapon({ hit: -8 })).hit).toBe(0);
    expect(weigh({}, weapon({ hit: -40 })).hit).toBe(0);
    expect(weigh({}, weapon({ hit: -7 })).hit).toBeCloseTo(0.05);
  });

  it('reads the melee AC up close and the ranged one from afar', () => {
    const acs = { rangedAc: 16, meleeAc: 10 };
    expect(weigh({}, weapon({ hit: 0 }), acs).hit).toBeCloseTo(0.25);
    expect(weigh(melee, knife({ hit: 0 }), { ...acs, ...melee }).hit).toBeCloseTo(0.55);
  });

  it('takes in range, cover, a gun in melee, and blindness', () => {
    const base = weigh({}, weapon()).hit;
    expect(weigh({}, weapon(), { band: 'far' }).hit).toBeCloseTo(base - 0.1);
    expect(weigh({}, weapon(), { band: 'far', cover: true }).hit).toBeCloseTo(base - 0.2);
    expect(weigh(melee, weapon(), melee).hit).toBeCloseTo(base - 0.2);
    expect(weigh({}, weapon(), { blinded: true }).hit).toBeCloseTo(base + 0.2);
  });

  it('is null when the attack can’t reach', () => {
    const t = foe('t');
    const a = fighter('a');
    const b = battle([a, t]);
    expect(attackOdds(b, a, knife(), t)).toBeNull();
    expect(attackOdds(b, a, weapon({ loaded: 0 }), t)).toBeNull();
    expect(attackOdds(b, a, weapon(), { ...t, aboard: 'car' })).toBeNull();
  });

  it('adds a burst’s bonus only for guns that fire them', () => {
    const plain = weigh({}, weapon({ burst: true }));
    const burst = weigh({}, weapon({ burst: true }), {}, { burst: true });
    expect(burst.hit).toBeCloseTo(plain.hit + 0.1);
    expect(burst.damage).toMatchObject({ min: 3, max: 10 });
    expect(weigh({}, weapon(), {}, { burst: true })).toEqual(weigh({}, weapon()));
  });

  it('weighs total defense and a target who charged', () => {
    const base = weigh(melee, knife(), melee);
    const braced = weigh(melee, knife(), { ...melee, totalDefense: true });
    expect(braced.hit).toBeCloseTo(base.hit - 0.1);
    expect([base.shock, braced.shock]).toEqual([1, 0]);
    expect(weigh(melee, knife(), { ...melee, charging: true }).hit).toBeCloseTo(base.hit + 0.1);
  });

  it('weighs Bless, Curse, and a burning zombie’s frenzy', () => {
    const spell = fighter('x').spell;
    const base = weigh(melee, knife(), melee);
    const blessed = weigh({ ...melee, spell: { ...spell, bless: 1 } }, knife(), melee);
    expect(blessed.hit).toBeCloseTo(base.hit + 0.05);
    expect([blessed.shock, blessed.damage.min]).toEqual([2, 2]);
    const cursed = weigh(
      { ...melee, spell: { ...spell, curse: { penalty: 3, until: 1 } } },
      knife(),
      melee,
    );
    expect(cursed.hit).toBeCloseTo(base.hit - 0.15);
    expect([cursed.shock, cursed.damage.min, cursed.damage.max]).toEqual([0, 0, 1]);
    const frenzied = weigh({ ...melee, zombie: { ...undead, frenzy: true } }, knife(), melee);
    expect(frenzied.hit).toBeCloseTo(base.hit - 0.1);
  });
});

describe('a charge (CWN 2.4.4)', () => {
  it('is weighed as it lands: both in melee, +2 to hit, no matter the cover left behind', () => {
    const a = fighter('a', { weapons: [knife()] });
    const t = foe('t', { hp: 1000, meleeAc: 13, cover: true, traumaTarget: 99 });
    const b = battle([a, t]);
    const before = structuredClone(b);
    const odds = attackOdds(b, a, nth(a.weapons, 0), t, { charge: true }) as AttackOdds;
    expect(b).toEqual(before);
    expect(odds.hit).toBeCloseTo(0.55);
    const charge: Action = { kind: 'charge', actor: 'a', weapon: 0, target: 't' };
    agree(
      odds,
      exactly(b, 't', (copy, rng) => {
        expect(act(copy, rng, charge)).toBeNull();
      }),
    );
  });
});

describe('rerolls', () => {
  const near = { ...melee, rangedAc: 13, meleeAc: 13 };
  const p = 0.45;

  it('counts Martial Instinct while its rolls last (6.3.1.1)', () => {
    const c = { ...melee, graced: graced({ instinct: 1 }) };
    expect(weigh(c, knife(), near).hit).toBeCloseTo(1 - (1 - p) ** 2);
    expect(weigh({ ...c, dayUses: { 'martial-instinct': 1 } }, knife(), near).hit).toBeCloseTo(p);
  });

  it('counts Combat Precognition while there is room for its Strain (6.1.3.5)', () => {
    const c = { ...melee, ...precog(1) };
    expect(weigh({ ...c, strain: { taken: 0, room: 2 } }, knife(), near).hit).toBeCloseTo(
      1 - (1 - p) ** 2,
    );
    expect(weigh({ ...c, strain: { taken: 0, room: 1 } }, knife(), near).hit).toBeCloseTo(p);
    expect(weigh({ ...c, strain: null }, knife(), near).hit).toBeCloseTo(1 - (1 - p) ** 2);
  });

  it('counts Spiritbane against spirits, once a round, and its level in damage', () => {
    const c = { ...melee, graced: graced({ spiritbane: true }), strain: { taken: 0, room: 1 } };
    const spirit = { ...near, kind: 'spirit' as const, spirit: spiritTraits() };
    const odds = weigh(c, knife(), spirit);
    expect(odds.hit).toBeCloseTo(1 - (1 - p) ** 2);
    expect([odds.damage.min, odds.damage.max, odds.shock]).toEqual([5, 8, 5]);
    expect(weigh(c, knife(), near).hit).toBeCloseTo(p);
    const used = { ...c, graced: graced({ spiritbane: true, rerollRound: 1 }) };
    expect(weigh(used, knife(), spirit).hit).toBeCloseTo(p);
    expect(weigh({ ...c, strain: { taken: 0, room: 0 } }, knife(), spirit).hit).toBeCloseTo(p);
  });

  it('spends the Strain in order: Precognition’s first, then Spiritbane’s if any is left', () => {
    const c = { ...melee, ...precog(), graced: graced({ spiritbane: true, instinct: 1 }) };
    const spirit = { ...near, kind: 'spirit' as const, spirit: spiritTraits(), meleeAc: 7 };
    const chance = (room: number) =>
      weigh({ ...c, strain: { taken: 0, room } }, knife(), spirit).hit;
    const miss = 0.25;
    expect(chance(0)).toBeCloseTo(1 - miss ** 2);
    // One point goes to Precognition, though Spiritbane could have used it.
    expect(chance(1)).toBeCloseTo(1 - miss ** 3);
    expect(chance(2)).toBeCloseTo(1 - miss ** 4);
  });
});
