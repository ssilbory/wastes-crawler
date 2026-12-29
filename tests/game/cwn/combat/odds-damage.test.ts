import { describe, expect, it } from 'vitest';
import { attackOdds, type AttackOdds } from '../../../../src/game/cwn/combat/odds.ts';
import type { Combatant, CombatWeapon } from '../../../../src/game/cwn/combat/types.ts';
import { exactAttack } from './exact.ts';
import { battle, fighter, foe, knife, weapon } from './helpers.ts';
import { agree, graced, melee, precog, spiritTraits, undead, weigh } from './odds-helpers.ts';
import { kit } from './spell-helpers.ts';

describe('damage and Shock (CWN 2.4.6)', () => {
  it('gives the dice with every bonus folded in, never below nothing', () => {
    const odds = weigh({}, weapon({ damageBonus: 2 }));
    expect(odds.damage).toEqual({
      min: 3,
      max: 10,
      dice: [{ count: 1, sides: 8, modifier: 2 }],
    });
    expect(odds).toMatchObject({ shock: 0, headShot: 0, notes: [] });
    expect(weigh({}, weapon({ damageBonus: -5 })).damage).toMatchObject({ min: 0, max: 3 });
  });

  it('never lets a hit do less than its Shock (2.4.6.4)', () => {
    const heavy = knife({ shock: { damage: 6, maxAc: null }, shockBonus: 1 });
    const odds = weigh(melee, heavy, melee);
    expect([odds.shock, odds.damage.min, odds.damage.max]).toEqual([7, 7, 7]);
  });

  it('gives no Shock past the AC it reaches, to the immune, or from guns', () => {
    expect(weigh(melee, knife(), { ...melee, meleeAc: 16 }).shock).toBe(0);
    expect(weigh(melee, knife(), { ...melee, ignoresMeleeShock: true }).shock).toBe(0);
    expect(weigh(melee, weapon({ shock: { damage: 3, maxAc: null } }), melee).shock).toBe(0);
    const dermal = { ...melee, ignoresFirstShock: true };
    expect(weigh(melee, knife(), dermal).shock).toBe(0);
    expect(weigh(melee, knife(), { ...dermal, shockIgnoredThisRound: true }).shock).toBe(1);
  });

  it('adds toxins against all but drones and machines (3.4.5)', () => {
    const fang = knife({ toxin: { damage: 2, shock: 1 } });
    expect(weigh(melee, fang, melee)).toMatchObject({ shock: 2, damage: { min: 3, max: 6 } });
    for (const kind of ['machine', 'drone'] as const)
      expect(weigh(melee, fang, { ...melee, kind })).toMatchObject({
        shock: 1,
        damage: { min: 1, max: 4 },
      });
  });

  it('halves bullets against the undead, whom a natural 20 that hits kills (Sam’s call, 8f2)', () => {
    const shot = weigh({}, weapon(), { zombie: undead });
    expect(shot.damage).toEqual({
      min: 0,
      max: 4,
      dice: [{ count: 1, sides: 8, modifier: 0 }],
    });
    expect(shot.notes).toEqual([{ kind: 'half-damage' }]);
    expect(shot.headShot).toBeCloseTo(0.05);
    expect(weigh({}, weapon({ heavy: true }), { zombie: undead }).damage.max).toBe(8);
    expect(weigh(melee, knife(), { ...melee, zombie: undead }).damage.max).toBe(4);
    expect(weigh({}, weapon({ hit: -40 }), { zombie: undead })).toMatchObject({
      hit: 0,
      headShot: 0,
    });
    // Every hit is a head shot when only a 20 will do.
    const long = weigh({}, weapon({ hit: -7 }), { zombie: undead });
    expect(long.headShot).toBeCloseTo(long.hit);
  });

  it('counts head shots through the rerolls', () => {
    const c = { ...precog(), graced: graced({ instinct: 1 }) };
    const odds = weigh(c, weapon({ hit: 3 }), { zombie: undead });
    expect(odds.headShot).toBeCloseTo(1 - 0.95 ** 2 + 0.45 ** 2 * 0.05);
  });
});

describe('Disrupt’s punch (CWN 6.1.3.5)', () => {
  const fists = knife({ id: 'unarmed-attack', shock: null });
  const mage = { ...melee, mage: kit([], { cast: 2, disrupt: 3 }) };

  it('adds Cast to hit and the charge’s d8s, which a creature may save against', () => {
    const plain = weigh({ ...mage, mage: kit([]) }, fists, melee);
    const odds = weigh(mage, fists, melee);
    expect(odds.hit).toBeCloseTo(plain.hit + 0.1);
    expect(odds.damage).toEqual({
      min: 1,
      max: 28,
      dice: [
        { count: 1, sides: 4, modifier: 0 },
        { count: 3, sides: 8, modifier: 0 },
      ],
    });
    expect(odds.notes).toEqual([{ kind: 'disrupt-save' }]);
    expect(weigh(mage, knife(), melee).damage.max).toBe(4);
  });

  it('can’t be saved against by a machine', () => {
    const odds = weigh(mage, fists, { ...melee, kind: 'machine' });
    expect(odds.damage).toMatchObject({ min: 4, max: 28 });
    expect(odds.notes).toEqual([]);
  });
});

describe('what the odds leave to a note', () => {
  it('warns of an Aura of Destruction, which only melee braves (6.2.8)', () => {
    const spirit = { ...melee, kind: 'spirit' as const, spirit: spiritTraits(5) };
    expect(weigh(melee, knife(), spirit).notes).toEqual([{ kind: 'aura', damage: 5 }]);
    expect(weigh(melee, weapon(), spirit).notes).toEqual([]);
  });

  it('tells of an armed Shock Burst, without its dice (3.4.5)', () => {
    const damage = { count: 2, sides: 6, modifier: 0 };
    const ready = (state: 'ready' | 'armed') => knife({ shockBurst: { damage, shock: 2, state } });
    const armed = weigh(melee, ready('armed'), melee);
    expect(armed.notes).toEqual([{ kind: 'shock-burst', damage, shock: 2 }]);
    expect({ ...armed, notes: [] }).toEqual(weigh(melee, ready('ready'), melee));
  });

  it('hands out a copy of the Shock Burst’s dice, not the battle’s own', () => {
    const damage = { count: 2, sides: 6, modifier: 0 };
    const note = weigh(melee, knife({ shockBurst: { damage, shock: 2, state: 'armed' } }), melee)
      .notes[0];
    expect(note?.kind === 'shock-burst' && note.damage).not.toBe(damage);
  });

  it('tells of a spirit beside its summoner, ready to take a Traumatic Hit (6.2.8)', () => {
    const spirit = (patch: Partial<Combatant> = {}, powers = ['myrmidons-shield']) =>
      foe('Warden', {
        kind: 'spirit',
        spirit: { ...spiritTraits(), summoner: 't', powers },
        ...patch,
      });
    const notes = (w: CombatWeapon, guard: Combatant) => weigh({}, w, {}, {}, [guard]).notes;
    expect(notes(weapon(), spirit())).toEqual([{ kind: 'guarded', by: 'Warden' }]);
    for (const [w, guard] of [
      [weapon({ trauma: null }), spirit()],
      [weapon({ nonLethal: true }), spirit()],
      [weapon(), spirit({}, [])],
      [weapon(), spirit({ band: 'far' })],
      [weapon(), spirit({ status: 'down' })],
    ] as const)
      expect(notes(w, guard)).toEqual([]);
  });
});

describe('vehicles (CWN 2.4.8, 3.9.3)', () => {
  const car = (id: string, patch: Partial<Combatant> = {}) =>
    foe(id, { kind: 'vehicle', armor: 6, rangedAc: 13, morale: null, ...patch });

  it('weighs a parked vehicle, one on the move, and one a machine spirit rides', () => {
    const base = weigh({}, weapon({ hit: 3, toxin: { damage: 2, shock: 1 } }), car('t'));
    expect(base.hit).toBeCloseTo(0.75);
    expect(base.damage).toMatchObject({ min: 1, max: 8 });
    expect(base.notes).toEqual([{ kind: 'armor', armor: 6 }]);
    const driver = foe('d', { aboard: 't', driving: true, skills: { drive: 2 } });
    expect(weigh({}, weapon({ hit: 3 }), car('t'), {}, [driver]).hit).toBeCloseTo(0.45);
    const ghost = foe('g', {
      kind: 'spirit',
      aboard: 't',
      spirit: { ...spiritTraits(), powers: ['ghost-in-the-machine'] },
    });
    expect(weigh({}, weapon({ hit: 3 }), car('t'), {}, [ghost]).hit).toBeCloseTo(0.65);
  });

  it('gives no reroll or spell damage against one, as attack() gives none', () => {
    const c = {
      ...precog(),
      graced: graced({ instinct: 1 }),
      spell: { ...fighter('x').spell, precog: true, bless: 1 },
    };
    const odds = weigh(c, weapon({ hit: 3 }), car('t'));
    expect(odds.hit).toBeCloseTo(0.8);
    expect(odds.damage).toMatchObject({ min: 1, max: 8 });
    const fists = knife({ id: 'unarmed-attack' });
    const mage = { ...melee, mage: kit([], { cast: 1, disrupt: 3 }) };
    expect(weigh(mage, fists, car('t', melee)).damage.max).toBe(4);
  });

  it('gives a mounted gun its gunner’s bonus, and a machine spirit’s aim', () => {
    const mount = weapon({ mounted: true, hit: -20 });
    const ride = fighter('ride', { kind: 'vehicle', weapons: [mount] });
    const ghost = fighter('g', {
      kind: 'spirit',
      aboard: 'ride',
      spirit: { ...spiritTraits(), powers: ['ghost-in-the-machine'] },
    });
    const gunner = fighter('gunner', { aboard: 'ride', gunnery: 4 });
    const t = foe('t', { rangedAc: 13 });
    const plain = battle([ride, gunner, t]);
    const ridden = battle([ride, gunner, t, ghost]);
    for (const [b, hit] of [
      [plain, 0.6],
      [ridden, 0.65],
    ] as const) {
      const odds = attackOdds(b, gunner, mount, t) as AttackOdds;
      expect(odds.hit).toBeCloseTo(hit);
      agree(odds, exactAttack(b, gunner, mount, t));
    }
  });
});
