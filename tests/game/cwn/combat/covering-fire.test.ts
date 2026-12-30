import { describe, expect, it } from 'vitest';
import { act, whyNot } from '../../../../src/game/cwn/combat/actions.ts';
import { rakeOdds } from '../../../../src/game/cwn/combat/rake.ts';
import type { Spot } from '../../../../src/game/cwn/combat/spots.ts';
import type { Battle, Combatant } from '../../../../src/game/cwn/combat/types.ts';
import type { Band } from '../../../../src/rules/cwn/bands.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { battle, fighter, foe, knife, nth, weapon } from './helpers.ts';
import { onFoot, order, spot } from './team-helpers.ts';

// Covering fire (vendor/cwn-srd 3.4.1.2, 3.4.2; docs/rules-adaptation.md, Chrome Wastes: Covering
// fire). Dice: the damage, then for each of those caught a save and a Trauma Die if it fails.
const auto = (patch: Parameters<typeof weapon>[0] = {}) =>
  weapon({
    ...{ id: 'auto', name: 'Automatic Rifle', suppress: 'braced', twoHanded: true },
    ...{ range: { normal: 100, max: 300 }, damage: { count: 1, sides: 12, modifier: 0 } },
    ...patch,
  });
const wall = (band: Spot['band'] = 'close') => spot('wall', { band });
const gunner = (patch: Partial<Combatant> = {}, gun = auto()) =>
  fighter('a', { spot: 'wall', weapons: [gun], ...patch });
const open = (patch: Partial<Combatant> = {}, gun = auto()) => {
  const a = gunner(patch, gun);
  delete a.spot;
  return a;
};
const rake = (band: Band = 'close') => ({ kind: 'suppress', actor: 'a', weapon: 0, band }) as const;
const fight = (list: Combatant[], spots: Spot[] = [wall()]): Battle => onFoot(list, {}, spots);
const hale = { hp: 30, maxHp: 30 };
const lost = (b: Battle) =>
  b.combatants.filter((c) => c.side === 'enemy').map((c) => c.maxHp - c.hp);

describe('who can lay covering fire', () => {
  const why = (a: Combatant, list: Combatant[] = [foe('t')], spots?: Spot[], band?: Band) =>
    whyNot(fight([a, ...list], spots), rake(band));

  it('takes a gun for it, two rounds, and the Main action', () => {
    expect(why(gunner())).toBeNull();
    expect(why(gunner({}, weapon()))).toBe('not a gun for covering fire');
    expect(why(gunner({}, auto({ loaded: 1 })))).toBe('it takes two rounds');
    expect(why(gunner({}, auto({ loaded: 2 })))).toBeNull();
    expect(why(gunner({ mainUsed: true }))).toBe('the Main action is spent');
    expect(whyNot(fight([gunner(), foe('t')]), { ...rake(), weapon: 4 })).toBe('no such weapon');
  });

  it('takes any cover to brace on, or a fixed mount for the heavy guns', () => {
    expect(why(open())).toBe('brace it behind cover first');
    expect(why(gunner(), [foe('t')], [spot('wall', { cover: 'light' })])).toBeNull();
    const heavy = auto({ suppress: 'fixed', heavy: true });
    expect(why(gunner({}, heavy))).toBe('it takes a fixed mount');
    expect(why(open({ fixed: true }, heavy))).toBeNull();
    expect(why(open({ fixed: true }))).toBeNull();
  });

  it('takes a band within normal range with someone there to catch', () => {
    expect(
      why(gunner({}, auto({ range: { normal: 10, max: 300 } })), undefined, undefined, 'far'),
    ).toBe('past its normal range');
    expect(why(gunner(), undefined, undefined, 'far')).toBe('no one there');
    expect(why(gunner(), [foe('t', { status: 'down' })])).toBe('no one there');
    const theirs = spot('theirs', { side: 'enemy' });
    expect(why(gunner(), [foe('t', { spot: 'theirs' })], [wall(), theirs])).toBe(
      'they’re all behind heavy cover',
    );
  });

  it('can’t fire into melee past a friend, nor from it', () => {
    const near = { band: 'melee' } as const;
    const friend = (patch: Partial<Combatant>) => fighter('f', { ...near, ...patch });
    expect(why(gunner(), [foe('t', near), friend({})], undefined, 'melee')).toBe(
      'a friend is in the way',
    );
    expect(
      why(gunner(), [foe('t', near), friend({ status: 'down' })], undefined, 'melee'),
    ).toBeNull();
    expect(why(gunner({ ...near, fixed: true }), [foe('t', near)], undefined, 'melee')).toBe(
      'a friend is in the way',
    );
  });

  it('gives the reason a shot would where no one there can be hit', () => {
    const fog = foe('t', { band: 'close' });
    const held = gunner({ band: 'melee', fixed: true });
    const b = fight([held, fog, foe('u', { band: 'melee', weapons: [knife()] })]);
    expect(whyNot(b, rake())).toMatch(/melee/);
  });

  it('is only for a fight on foot', () => {
    expect(whyNot(battle([gunner(), foe('t')]), rake())).toBe('only in a fight on foot');
  });
});

describe('covering fire', () => {
  it('does half the damage, rounded up, to all who fail to get down, and spends two rounds', () => {
    const b = fight([
      gunner(),
      foe('t', hale),
      foe('u', hale),
      foe('far', { ...hale, band: 'far' }),
    ]);
    order(b, rake(), scriptedRng([7, 2, 1, 19]));
    expect(lost(b)).toEqual([4, 0, 0]);
    expect(nth(b.combatants, 0).weapons[0]?.loaded).toBe(6);
    expect(nth(b.combatants, 0).mainUsed).toBe(true);
    expect(b.log).toEqual([
      'a rakes close range with Automatic Rifle.',
      't is caught in it for 4.',
      'u gets down in time.',
    ]);
    expect(b.events?.map((e) => [e.target, e.kind, e.amount, e.rake])).toEqual([
      ['t', 'hit', 4, { no: 0, band: 'close' }],
      ['u', 'miss', 0, { no: 0, band: 'close' }],
    ]);
  });

  it('rolls a Trauma Die for each, so one may take a Traumatic Hit and the next not', () => {
    const b = fight([gunner(), foe('t', hale), foe('u', { ...hale, soak: 3 })]);
    order(b, rake(), scriptedRng([7, 2, 6, 2, 1]));
    expect(lost(b)).toEqual([12, 1]);
    expect(b.combatants.map((c) => c.traumatized)).toEqual([false, true, false]);
    expect(b.log.slice(1)).toEqual([
      't is caught in it, a Traumatic Hit, for 12.',
      'u is caught in it for 1 (3 soaked).',
    ]);
  });

  it('spares those behind heavy cover, not light', () => {
    const spots = [
      wall(),
      spot('hard', { side: 'enemy' }),
      spot('soft', { side: 'enemy', cover: 'light' }),
    ];
    const b = fight(
      [gunner(), foe('t', { ...hale, spot: 'hard' }), foe('u', { ...hale, spot: 'soft' })],
      spots,
    );
    expect(rakeOdds(b, nth(b.combatants, 0), auto(), 'close')).toMatchObject({
      caught: [{ id: 'u', chance: 0.7, min: 1, max: 6 }],
      safe: ['t'],
    });
    order(b, rake(), scriptedRng([8, 2, 1]));
    expect(lost(b)).toEqual([0, 4]);
  });

  it('goes through them in the order they stand in the fight, passengers too', () => {
    const b = fight([gunner(), foe('t', { ...hale, kind: 'passenger' }), foe('u', hale)]);
    expect(rakeOdds(b, nth(b.combatants, 0), auto(), 'close').caught.map((x) => x.id)).toEqual([
      't',
      'u',
    ]);
    order(b, rake(), scriptedRng([6, 20, 1, 1]));
    expect(b.events?.map((e) => [e.target, e.kind])).toEqual([
      ['t', 'miss'],
      ['u', 'hit'],
    ]);
  });

  it('ends the fight once, when the last of them falls partway through', () => {
    const b = fight([
      gunner(),
      foe('t', { hp: 3 }),
      foe('u', { hp: 3 }),
      foe('v', { hp: 3, band: 'far', status: 'down' }),
    ]);
    order(b, rake(), scriptedRng([10, 2, 1, 2, 1, 3, 4]));
    expect(b.combatants.map((c) => c.status)).toEqual(['up', 'dead', 'dead', 'down']);
    expect(b.winner).toBe('party');
  });

  it('checks morale once, after everyone has had theirs', () => {
    const list = [1, 2, 3, 4].map((i) =>
      foe(`t${i}`, { hp: i < 3 ? 3 : 30, maxHp: 30, morale: 7 }),
    );
    const b = fight([gunner(), ...list]);
    order(b, rake(), scriptedRng([10, 2, 1, 2, 1, 20, 20, 6, 6]));
    expect(b.moraleChecked).toEqual({ firstDeath: true, halfDown: false });
    const at = b.log.findIndex((l) => /breaks|flee|run/i.test(l));
    expect(at).toBeGreaterThan(b.log.indexOf('t4 gets down in time.'));
  });

  it('does half again to the undead, with no head shot', () => {
    const zombie = { undead: true, infects: false, fearsFire: false, frenzy: false };
    const b = fight([gunner(), foe('z', { ...hale, kind: 'npc', zombie, traumaTarget: 7 })]);
    order(b, rake(), scriptedRng([12, 2, 1]));
    expect(b.log.join()).not.toMatch(/head/);
    expect(lost(b)).toEqual([3]);
  });

  it('leaves a mark for the shot it is for, and no one can step in front', () => {
    const u = foe('u', { ...hale, team: { shield: { ward: 't', met: {} } } });
    const b = fight([gunner(), foe('t', { ...hale, markedBy: 'm' }), u, fighter('m')]);
    order(b, rake(), scriptedRng([4, 2, 1, 19]));
    expect(nth(b.combatants, 1).markedBy).toBe('m');
    expect(lost(b)).toEqual([2, 0]);
  });

  it('has a guardian spirit take the Traumatic Hit, and leaves it out once it has fallen', () => {
    const spirit: NonNullable<Combatant['spirit']> = {
      ...{ summoner: 't', ritual: true, hitDice: 1, form: 'physical', level: 1, uses: {} },
      ...{ powers: ['myrmidons-shield'], readyRound: 1, misleadRound: null, aura: null },
    };
    const s = foe('s', { ...hale, hp: 5, kind: 'spirit', morale: null, spirit });
    const b = fight([gunner(), foe('t', { ...hale, morale: null }), s]);
    order(b, rake(), scriptedRng([8, 2, 6]));
    expect(b.combatants.map((c) => c.status === 'up')).toEqual([true, true, false]);
    expect(lost(b)[0]).toBe(4);
    expect(b.events?.map((e) => e.target)).toEqual(['t']);
  });

  it('knocks out with a gun that doesn’t kill, and hurts machines without a Trauma Die', () => {
    const soft = auto({ nonLethal: true });
    const b = fight([
      gunner({}, soft),
      foe('t', { hp: 1, morale: null }),
      foe('far', { band: 'far' }),
    ]);
    order(b, rake(), scriptedRng([8, 2]));
    expect(nth(b.combatants, 1).status).toBe('down');
    const drones = [auto(), auto({ vsMachines: true })].map((gun) => {
      const d = fight([gunner({}, gun), foe('d', { ...hale, kind: 'drone', traumaTarget: 6 })]);
      order(d, rake(), scriptedRng(gun.vsMachines ? [8, 2, 6] : [8, 2]));
      return lost(d)[0];
    });
    expect(drones).toEqual([4, 12]);
  });

  it('does no harm that Soak stops, and takes no rounds from a gun with no magazine', () => {
    const gun = auto({ loaded: null, magazine: null });
    const b = fight([gunner({}, gun), foe('t', { ...hale, soak: 9 })]);
    order(b, rake(), scriptedRng([8, 2, 1]));
    expect(b.events?.[0]).toMatchObject({ kind: 'turned', amount: 0 });
    expect(b.log.at(-1)).toBe('t is caught in it for 0 (4 soaked).');
    expect(nth(b.combatants, 0).weapons[0]?.loaded).toBeNull();
  });

  it('does nothing when it can’t be laid', () => {
    const b = fight([gunner(), foe('t')]);
    expect(act(b, scriptedRng([]), rake('far'))).toBe('no one there');
    expect(b.log).toEqual([]);
  });
});
