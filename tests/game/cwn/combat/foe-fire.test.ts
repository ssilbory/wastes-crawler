import { describe, expect, it } from 'vitest';
import { autoTurn } from '../../../../src/game/cwn/combat/ai.ts';
import { attackFor } from '../../../../src/game/cwn/combat/crew-team.ts';
import { fireFor } from '../../../../src/game/cwn/combat/fire-choice.ts';
import { intentOf, problem, type Intent } from '../../../../src/game/cwn/combat/foe-intents.ts';
import { plansNow, settlePlans } from '../../../../src/game/cwn/combat/foe-plans.ts';
import { roleOf } from '../../../../src/game/cwn/combat/roles.ts';
import type { Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { pinCost, threat } from '../../../../src/game/cwn/combat/worth.ts';
import { fighter, foe, knife, nth, weapon } from './helpers.ts';
import { high, kit, low, s } from './spell-helpers.ts';
import { onFoot, order, spot } from './team-helpers.ts';

// When foes and auto-resolve lay covering fire and pin, and what a pin does to a foe's plan
// (docs/rules-adaptation.md, Chrome Wastes: Covering fire, Pin, and Foe plans).
const burst = (patch: Parameters<typeof weapon>[0] = {}) => weapon({ burst: true, ...patch });
const auto = () =>
  weapon({ suppress: 'braced', magazine: 20, loaded: 20, range: { normal: 100, max: 300 } });
const others = () => [foe('u', { weapons: [weapon()] }), foe('v', { weapons: [weapon()] })];
const shooter = (patch: Partial<Combatant> = {}) => foe('g', { weapons: [burst()], ...patch });
const spots = [
  spot('nest', { side: 'enemy' }),
  spot('wall'),
  spot('crates', { cover: 'light', room: 2 }),
];
const deadly = () => fighter('deadly', { weapons: [weapon({ hit: 9, damageBonus: 6 })] });
const hale = { hp: 90, maxHp: 90 };

describe('what a foe does instead of a shot', () => {
  const choice = (g: Combatant, crew: Combatant[], more = others()) =>
    fireFor(onFoot([g, ...more, ...crew], { turn: 'enemy' }, spots), g, roleOf(g));

  it('pins the most dangerous of the crew who isn’t in heavy cover', () => {
    expect(choice(shooter(), [fighter('a'), deadly()])).toEqual({
      ...{ kind: 'pin', weapon: 0, target: 'deadly' },
    });
    const safe = { ...deadly(), spot: 'wall' };
    expect(choice(shooter(), [fighter('a', { spot: 'crates' }), safe])).toMatchObject({
      target: 'a',
    });
    expect(choice(shooter(), [safe])).toBeNull();
  });

  it('needs two others up to follow it, and no one pinned already', () => {
    expect(choice(shooter(), [deadly()], [nth(others(), 0)])).toBeNull();
    const pinned = fighter('a', { pinned: { by: 'u' } });
    expect(choice(shooter(), [pinned, deadly()])).toBeNull();
  });

  it('is for shooters and leaders, not a rusher or a gun that can’t', () => {
    const rusher = { fights: 'rusher', leads: false } as const;
    expect(choice(shooter({ role: rusher }), [deadly()])).toBeNull();
    expect(choice(shooter({ role: { ...rusher, leads: true } }), [deadly()])?.kind).toBe('pin');
    expect(choice(shooter({ weapons: [weapon()] }), [deadly()])).toBeNull();
  });

  it('lays covering fire over the band where it catches the most, if two or more', () => {
    const gunner = () => shooter({ weapons: [auto()], spot: 'nest' });
    const far = (id: string) => fighter(id, { band: 'far' });
    expect(choice(gunner(), [fighter('a'), far('b'), far('c')])).toEqual({
      ...{ kind: 'suppress', weapon: 0, band: 'far' },
    });
    expect(choice(gunner(), [fighter('a'), far('b')])).toBeNull();
    // One worth more alone than two together doesn't keep the two from being raked.
    const frail = { ...hale, evasionSave: 20 };
    const quick = { ...hale, evasionSave: 2, band: 'far' } as const;
    expect(
      choice(gunner(), [fighter('a', frail), fighter('b', quick), fighter('c', quick)]),
    ).toMatchObject({ kind: 'suppress', band: 'far' });
    const rider = fighter('rider', { kind: 'passenger' });
    expect(choice(gunner(), [fighter('a'), rider])).toBeNull();
    expect(choice(shooter({ weapons: [auto()] }), [fighter('a'), fighter('b')])).toBeNull();
  });
});

describe('a foe’s plan to pin or rake', () => {
  it('is shown, kept, and carried out', () => {
    const g = shooter();
    const b = onFoot([deadly(), g, ...others()], { turn: 'enemy' }, spots);
    settlePlans(b);
    const plan = b.plans?.g;
    expect(plan).toEqual({ kind: 'pin', weapon: 0, target: 'deadly' });
    expect(b.plans?.u?.kind).toBe('shoot');
    autoTurn(b, low, g);
    expect(b.log[0]).toBe('g pins deadly down with Heavy Pistol.');
    expect(nth(b.combatants, 0).pinned).toEqual({ by: 'g' });
  });

  it('rakes the crew', () => {
    const g = shooter({ weapons: [auto()], spot: 'nest' });
    const b = onFoot([fighter('a', hale), fighter('b', hale), g], { turn: 'enemy' }, spots);
    settlePlans(b);
    expect(b.plans?.g).toEqual({ kind: 'suppress', weapon: 0, band: 'close' });
    autoTurn(b, low, g);
    expect(b.events?.map((e) => [e.target, e.rake?.band])).toEqual([
      ['a', 'close'],
      ['b', 'close'],
    ]);
  });

  it('is off once they are in heavy cover, or out of the band', () => {
    const g = shooter({ weapons: [auto()], spot: 'nest' });
    const a = fighter('a');
    const b = onFoot([a, fighter('b', { status: 'down' }), g], {}, spots);
    const rake: Intent = { kind: 'suppress', weapon: 0, band: 'close' };
    expect(problem(b, g, rake)).toBeNull();
    a.spot = 'wall';
    expect(problem(b, g, rake)).toBe(
      'no covering fire at close range, they’re all behind heavy cover',
    );
    a.band = 'far';
    expect(problem(b, g, rake)).toBe('no covering fire at close range, no one there');
  });

  it('is off once its target is out of its range or pinned', () => {
    const g = shooter();
    const a = fighter('a', { band: 'far' });
    const pin: Intent = { kind: 'pin', weapon: 0, target: 'a' };
    expect(problem(onFoot([a, g]), g, pin)).toBe('it can’t pin a, past its normal range');
    const held = fighter('a', { pinned: { by: 'u' } });
    expect(problem(onFoot([held, g]), g, pin)).toBe('it can’t pin a, already pinned');
    expect(problem(onFoot([fighter('a'), g]), g, pin)).toBeNull();
  });

  it('counts on the crew being free by then', () => {
    const b = onFoot([{ ...deadly(), pinned: { by: 'u' } }, shooter(), ...others()], {}, spots);
    b.plans = { g: { kind: 'pin', weapon: 0, target: 'deadly' } };
    expect(plansNow(b).get('g')).toMatchObject({ spoiled: null });
  });

  it('sets off a shot held for it', () => {
    for (const [g, plan] of [
      [shooter(), { kind: 'pin', weapon: 0, target: 'a' }],
      [
        shooter({ weapons: [auto()], spot: 'nest' }),
        { kind: 'suppress', weapon: 0, band: 'close' },
      ],
    ] as const) {
      const b = onFoot([fighter('a', hale), fighter('c', hale), { ...g, ...hale }], {}, spots);
      order(b, { kind: 'hold', actor: 'c', weapon: 0, target: 'g' });
      Object.assign(b, { turn: 'enemy', plans: { g: plan } });
      autoTurn(b, high, nth(b.combatants, 2));
      expect(b.log).toContain('c was holding for this: g acts.');
      expect(b.events?.[0]?.actor).toBe('c');
    }
  });
});

describe('a foe pinned by the crew', () => {
  const play = (g: Combatant, plan: Intent, crew: Combatant[]) => {
    const b = onFoot([...crew, g], { turn: 'enemy', plans: { g: plan } }, spots);
    const why = problem(b, g, plan);
    autoTurn(b, high, g);
    return { b, why };
  };
  const pinned = { pinned: { by: 'a' } };

  it('gives up a rush, and stays where it is', () => {
    const g = foe('g', { weapons: [knife()], ...pinned });
    const { b, why } = play(g, { kind: 'rush', target: 'a' }, [fighter('a')]);
    expect([why, g.band]).toEqual(['it’s pinned down', 'close']);
    expect(b.log[0]).toBe('g changes plans: it’s pinned down.');
    expect(b.events ?? []).toEqual([]);
  });

  it('still strikes whoever is already beside it', () => {
    const near = { band: 'melee' } as const;
    const g = foe('g', { weapons: [knife({ hit: 9 })], ...pinned, ...near });
    const { b, why } = play(g, { kind: 'rush', target: 'a' }, [fighter('a', near)]);
    expect([why, b.events?.[0]?.target]).toEqual([null, 'a']);
  });

  it('can’t move up or go for cover', () => {
    const g = foe('g', { weapons: [weapon({ loaded: 0 })], ...pinned });
    const { why } = play(g, { kind: 'cover' }, [fighter('a')]);
    expect(why).toBe('it’s pinned down');
    const far = foe('g', { weapons: [knife()], band: 'far', ...pinned });
    expect(play(far, { kind: 'move' }, [fighter('a')]).why).toBe('it’s pinned down');
  });

  it('keeps a plan that is off for some other reason to that reason', () => {
    const g = foe('g', { weapons: [weapon()], ...pinned });
    const a = fighter('a', { status: 'down' });
    const { why } = play(g, { kind: 'shoot', target: 'a', weapon: 0 }, [a, fighter('b')]);
    expect(why).toBe('a is out of the fight');
  });

  it('still shoots and works magic', () => {
    const g = foe('g', { weapons: [weapon()], ...pinned });
    const { b, why } = play(g, { kind: 'shoot', target: 'a', weapon: 0 }, [fighter('a', hale)]);
    expect([why, b.events?.length]).toEqual([null, 1]);
    const mage = foe('g', { mage: kit(['blast']), weapons: [], ...pinned });
    const cast = intentOf(onFoot([fighter('a', hale), mage], { turn: 'enemy' }), mage) as Intent;
    expect(play(mage, cast, [fighter('a', hale)]).b.log.join()).toMatch(/g casts/);
  });

  it('sets off nothing held for a foe who comes closer, as it can’t', () => {
    const g = foe('g', { weapons: [knife()], ...pinned });
    const b = onFoot([fighter('a'), g], {}, spots);
    order(b, { kind: 'hold', actor: 'a', weapon: 0, target: null });
    Object.assign(b, { turn: 'enemy', plans: { g: { kind: 'rush', target: 'a' } } });
    autoTurn(b, s(), g);
    expect(b.events ?? []).toEqual([]);
  });
});

describe('auto-resolve for the crew', () => {
  const shot = { kind: 'attack', actor: 'a', weapon: 0, target: 'g' } as const;

  it('rakes when it does more than a shot', () => {
    const a = fighter('a', { weapons: [auto()], spot: 'wall' });
    const list = [1, 2, 3].map((i) => foe(`t${i}`, hale));
    const b = onFoot([a, foe('g', hale), ...list], {}, spots);
    expect(attackFor(b, a, shot)).toEqual({
      ...{ kind: 'suppress', actor: 'a', weapon: 0, band: 'close' },
    });
  });

  it('pins a foe who would do far more than the shot', () => {
    const a = fighter('a', { weapons: [burst({ hit: -4 })] });
    const g = foe('g', { ...hale, weapons: [knife({ hit: 6, damageBonus: 20 })] });
    const b = onFoot([a, g]);
    expect(attackFor(b, a, shot)).toEqual({
      ...{ kind: 'pin', actor: 'a', weapon: 0, target: 'g' },
    });
    const guard = { ...a, kind: 'npc' } as const;
    expect(attackFor(onFoot([guard, g]), guard, shot).kind).toBe('pin');
  });

  it('shoots otherwise, and always without ground', () => {
    const a = fighter('a', { weapons: [burst({ hit: 6 })] });
    expect(attackFor(onFoot([a, foe('g')]), a, shot)).toBe(shot);
    const b = onFoot([a, foe('g', { weapons: [knife({ hit: 9, damageBonus: 90 })] })]);
    delete b.ground;
    expect(attackFor(b, a, shot)).toBe(shot);
  });
});

describe('what a fighter threatens', () => {
  it('counts closing in to strike, unless something holds them', () => {
    const g = foe('g', { weapons: [knife({ hit: 6, damageBonus: 8 })] });
    const b = onFoot([fighter('a', hale), g]);
    expect(threat(b, g)).toBeGreaterThan(0);
    expect(pinCost(b, g)).toBe(threat(b, g));
    expect(threat(b, { ...g, fixed: true })).toBe(0);
    expect(threat(onFoot([fighter('a', { band: 'far' }), g]), g)).toBe(0);
    expect(threat(onFoot([g]), g)).toBe(0);
  });
});
