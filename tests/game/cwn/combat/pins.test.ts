import { describe, expect, it } from 'vitest';
import { whyNot, type Action } from '../../../../src/game/cwn/combat/actions.ts';
import { finishTurn } from '../../../../src/game/cwn/combat/ai.ts';
import { shieldFor } from '../../../../src/game/cwn/combat/crew-team.ts';
import { flee, staysPut } from '../../../../src/game/cwn/combat/harm.ts';
import { attackOdds } from '../../../../src/game/cwn/combat/odds.ts';
import { endTurn } from '../../../../src/game/cwn/combat/round.ts';
import type { Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { battle, fighter, foe, knife, nth, weapon } from './helpers.ts';
import { caster, high, low } from './spell-helpers.ts';
import { guard, onFoot, order, spot } from './team-helpers.ts';

// Pins (house rule, docs/rules-adaptation.md, Chrome Wastes: Pin).
const gun = (patch: Parameters<typeof weapon>[0] = {}) =>
  weapon({ burst: true, name: 'Rifle', ...patch });
const pinner = (patch: Partial<Combatant> = {}) => fighter('a', { weapons: [gun()], ...patch });
const pin = { kind: 'pin', actor: 'a', weapon: 0, target: 't' } as const;
const pinned = { pinned: { by: 'x' } };

describe('pinning someone', () => {
  const why = (a: Combatant, t: Combatant = foe('t')) => whyNot(onFoot([a, t]), pin);

  it('takes a gun that fires bursts, three rounds, and a target in normal range', () => {
    expect(why(pinner())).toBeNull();
    expect(why(pinner({ weapons: [weapon()] }))).toBe('it takes a gun that fires bursts');
    expect(why(pinner({ weapons: [gun({ loaded: 2 })] }))).toBe('it takes three rounds');
    expect(why(pinner({ weapons: [gun({ loaded: null, magazine: null })] }))).toBeNull();
    expect(why(pinner(), foe('t', { band: 'far' }))).toBe('past its normal range');
    expect(why(pinner(), foe('t', { status: 'down' }))).toBe('no such target');
    expect(why(pinner(), fighter('t'))).toBe('no such target');
    expect(why(pinner(), foe('u'))).toBe('no such target');
    expect(whyNot(battle([pinner(), foe('t')]), pin)).toBe('only in a fight on foot');
    const held = onFoot([
      pinner({ band: 'melee', weapons: [gun({ twoHanded: true })] }),
      ...[foe('t'), foe('u', { band: 'melee', weapons: [knife()] })],
    ]);
    expect(whyNot(held, pin)).toMatch(/melee/);
  });

  it('can’t pin drones, machines, spirits, the mindless, or those already pinned', () => {
    for (const patch of [
      ...(['drone', 'machine', 'spirit'] as const).map((kind) => ({ kind })),
      { mindless: true as const },
    ])
      expect(why(pinner(), foe('t', patch))).toBe('t can’t be pinned');
    expect(why(pinner(), foe('t', pinned))).toBe('already pinned');
  });

  it('does no harm, spends three rounds, and holds those who fail to get clear', () => {
    const b = onFoot([pinner(), foe('t')]);
    order(b, pin, scriptedRng([14]));
    expect(nth(b.combatants, 1)).toMatchObject({ pinned: { by: 'a' }, hp: 10 });
    expect(nth(b.combatants, 0)).toMatchObject({ mainUsed: true, weapons: [{ loaded: 5 }] });
    expect(b.log).toEqual(['a pins t down with Rifle.']);
    expect(b.events).toMatchObject([{ kind: 'turned', target: 't', amount: 0, pin: true }]);
  });

  it('takes no rounds from a gun with no magazine', () => {
    const b = onFoot([pinner({ weapons: [gun({ loaded: null, magazine: null })] }), foe('t')]);
    order(b, pin, scriptedRng([1]));
    expect(nth(b.combatants, 0).weapons[0]?.loaded).toBeNull();
  });

  it('comes to nothing if the save is made', () => {
    const b = onFoot([pinner(), foe('t')]);
    order(b, pin, scriptedRng([15]));
    expect(nth(b.combatants, 1).pinned).toBeUndefined();
    expect(b.log).toEqual(['a fires a burst over t, who keeps moving.']);
    expect(b.events).toMatchObject([{ kind: 'miss', pin: false }]);
  });
});

describe('those pinned', () => {
  const crew = (patch: Partial<Combatant> = {}) =>
    fighter('p', { ...pinned, weapons: [gun(), knife()], ...patch });
  const loose = (patch: Partial<Combatant> = {}) => {
    const c = crew(patch);
    delete c.pinned;
    return c;
  };
  const by = (a: object) => ({ actor: 'p', ...a }) as Action;

  it('can’t move by any way there is', () => {
    const b = onFoot([crew(), foe('t')], {}, [spot('s')]);
    for (const a of [
      { kind: 'move', toward: true },
      { kind: 'move', toward: false },
      { kind: 'charge', weapon: 1, target: 't' },
      { kind: 'take-spot', spot: 's' },
    ])
      expect(whyNot(b, by(a)), a.kind).toBe('pinned down');
    const near = onFoot([crew({ band: 'melee' }), foe('t', { band: 'melee', weapons: [knife()] })]);
    expect(whyNot(near, by({ kind: 'withdraw' }))).toBe('pinned down');
    expect(whyNot(near, by({ kind: 'attack', weapon: 1, target: 't' }))).toBeNull();
  });

  it('have -2 with a gun and nothing off a blade, and the odds say so', () => {
    const odds = (c: Combatant, t: Combatant, w: number) =>
      attackOdds(onFoot([c, t]), c, nth(c.weapons, w), t);
    const free = odds(loose(), foe('t'), 0);
    const held = odds(crew(), foe('t'), 0);
    expect((free?.hit ?? 0) - (held?.hit ?? 0)).toBeCloseTo(0.1);
    expect(held?.notes).toContainEqual({ kind: 'pinned', hit: -2 });
    const near = { band: 'melee' } as const;
    expect(odds(crew(near), foe('t', near), 1)?.notes).toEqual(
      odds(loose(near), foe('t', near), 1)?.notes,
    );
  });

  it('may still hold a shot, gang up, mark, and work magic', () => {
    const b = onFoot([crew(), foe('t'), foe('u')]);
    expect(whyNot(b, by({ kind: 'hold', weapon: 0, target: 't' }))).toBeNull();
    expect(whyNot(b, by({ kind: 'gang-up', weapon: 0, target: 't' }))).toBeNull();
    expect(whyNot(b, by({ kind: 'mark', target: 't' }))).toBeNull();
    const mage = caster(['blast'], pinned);
    expect(
      whyNot(onFoot([mage, foe('t')]), {
        kind: 'cast',
        actor: mage.id,
        spell: 'blast',
        target: 't',
      }),
    ).toBeNull();
  });

  it('shield only a friend beside them', () => {
    const shields = (band: Combatant['band']) =>
      whyNot(
        onFoot([crew(guard(1)), fighter('f', { band }), foe('t')]),
        by({ kind: 'shield', target: 'f' }),
      );
    expect([shields('close'), shields('melee')]).toEqual([null, 'pinned down']);
  });

  it('shield a friend from right where they are, or not at all', () => {
    const spots = [spot('wall', { room: 2 }), spot('car', { room: 2 })];
    const shield = by({ kind: 'shield', target: 'f' });
    const stand = (mine?: string, theirs?: string) =>
      onFoot(
        [
          crew({ ...guard(1), ...(mine && { spot: mine }) }),
          fighter('f', { ...(theirs && { spot: theirs }) }),
          foe('t'),
        ],
        {},
        spots,
      );
    for (const [mine, theirs] of [[], [undefined, 'wall'], ['wall', 'wall']]) {
      const b = stand(mine, theirs);
      order(b, shield, low);
      const p = nth(b.combatants, 0);
      expect(p.team?.shield?.ward).toBe('f');
      expect([p.spot, p.band, p.moveUsed]).toEqual([mine, 'close', true]);
    }
    for (const [mine, theirs] of [['wall'], ['wall', 'car']])
      expect(whyNot(stand(mine, theirs), shield)).toBe('pinned down behind other cover');
  });

  it('stop shielding a friend who leaves their cover, and keep it', () => {
    const team = { shield: { ward: 'f', met: {} } };
    const go = (made: typeof crew) => {
      const p = made({ ...guard(1), spot: 'wall', team });
      const list = [p, fighter('f', { spot: 'wall' }), foe('t')];
      const b = onFoot(list, {}, [spot('wall', { room: 2 }), spot('car')]);
      order(b, { kind: 'take-spot', actor: 'f', spot: 'car' }, low);
      return [p.spot, p.team?.shield?.ward];
    };
    expect(go(crew)).toEqual(['wall', undefined]);
    expect(go(loose)).toEqual([undefined, 'f']);
  });

  it('shield on auto-resolve only where they needn’t move', () => {
    const hurt = (theirs: string) => {
      const c = crew({ ...guard(3), hp: 90, maxHp: 90, spot: 'wall' });
      const f = fighter('f', { hp: 1, maxHp: 10, spot: theirs });
      const plans = { t: { kind: 'rush', target: 'f' } } as const;
      const spots = [spot('wall', { room: 2 }), spot('car', { room: 2 })];
      return shieldFor(onFoot([c, f, foe('t', { weapons: [knife()] })], { plans }, spots), c);
    };
    expect(hurt('car')).toBeNull();
    expect(hurt('wall')).toMatchObject({ kind: 'shield', target: 'f' });
  });

  it('are free again when their own side’s turn ends, and not before', () => {
    const b = onFoot([pinner(), foe('t', { weapons: [weapon()], ...pinned }), crew()]);
    endTurn(b);
    expect(b.combatants.map((c) => c.pinned !== undefined)).toEqual([false, true, false]);
    endTurn(b);
    expect(b.combatants.some((c) => c.pinned)).toBe(false);
  });

  it('stay pinned when someone closes with them', () => {
    const b = onFoot([crew(), foe('t', { weapons: [knife()] })], { turn: 'enemy' });
    order(b, { kind: 'charge', actor: 't', weapon: 0, target: 'p' }, low);
    expect(nth(b.combatants, 0)).toMatchObject({ band: 'melee', pinned: { by: 'x' } });
  });

  it('run once it ends, if they would have', () => {
    const b = onFoot([pinner(), foe('t', pinned), foe('boss', { ...pinned, boss: true })]);
    b.turn = 'enemy';
    expect(flee(nth(b.combatants, 1))).toBe(false);
    expect(nth(b.combatants, 1)).toMatchObject({ status: 'up', pinned: { runs: true } });
    nth(b.combatants, 2).status = 'down';
    endTurn(b);
    expect(nth(b.combatants, 1).status).toBe('fled');
    expect(b.log).toContain('t is up and running.');
    expect(b.winner).toBe('party');
  });

  it('run at the end of a surprise round too', () => {
    const t = foe('t', { pinned: { by: 'a', runs: true } });
    const b = onFoot([pinner(), t], { turn: 'enemy', surprise: { first: 'party', log: 'Now.' } });
    endTurn(b);
    expect([t.status, b.winner]).toEqual(['fled', 'party']);
  });

  it('are not said to be about to run if they never would', () => {
    const [t, boss] = [foe('t', pinned), foe('boss', { ...pinned, boss: true })];
    for (const c of [t, boss]) expect(flee(c)).toBe(false);
    expect(staysPut(t, 'stands.')).toBe('t would run, but is pinned down.');
    expect(staysPut(boss, 'stands.')).toBe('stands.');
  });

  it('say so when their nerve breaks', () => {
    const list = [1, 2, 3].map((i) => foe(`t${i}`, { ...pinned, hp: 1, morale: 2 }));
    const b = onFoot([pinner({ weapons: [weapon({ hit: 30 })] }), ...list]);
    order(b, { kind: 'attack', actor: 'a', weapon: 0, target: 't1' }, high);
    expect(b.log.join('\n')).toMatch(/would run, but (is|are) pinned down/);
    expect(nth(b.combatants, 2).status).toBe('up');
    expect(nth(b.combatants, 1).pinned).toBeUndefined();
  });

  it('are let go at the end of a turn played for them', () => {
    const b = onFoot([crew({ hp: 90, maxHp: 90 }), foe('t', { hp: 90 })]);
    finishTurn(b, high);
    expect(nth(b.combatants, 0).pinned).toBeUndefined();
  });
});
