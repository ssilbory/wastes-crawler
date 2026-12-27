import { describe, expect, it } from 'vitest';
import { advance, finishTurn } from '../../../../src/game/cwn/combat/ai.ts';
import { attackOdds } from '../../../../src/game/cwn/combat/odds.ts';
import { bestOf, gangOdds } from '../../../../src/game/cwn/combat/team-actions.ts';
import { gangOn } from '../../../../src/game/cwn/combat/team.ts';
import type { Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { exactAttack } from './exact.ts';
import { battle, fighter, foe, knife, nth, weapon } from './helpers.ts';
import { agree } from './odds-helpers.ts';
import { onFoot, order, why } from './team-helpers.ts';

// docs/rules-adaptation.md, Chrome Wastes: Gang up (vendor/cwn-srd/ 2.4.4 Swarm Attack).
const crew = (n: number, patch: Partial<Combatant> = {}) =>
  Array.from({ length: n }, (_, i) => fighter(`c${i}`, patch));
const join = (actor: string, target = 't', w = 0) =>
  ({ kind: 'gang-up', actor, weapon: w, target }) as const;
const strike = (actor: string, burst?: boolean) =>
  ({ kind: 'gang-attack', actor, ...(burst && { burst }) }) as const;
const tough = (patch: Partial<Combatant> = {}) =>
  foe('t', { hp: 100, maxHp: 100, rangedAc: 15, meleeAc: 15, traumaTarget: 99, ...patch });

describe('joining a gang', () => {
  it('takes the Main action of an operator on foot whose weapon reaches', () => {
    const [a, c] = [fighter('a'), fighter('c', { weapons: [knife()] })];
    const guard = fighter('g', { kind: 'npc' });
    const b = onFoot([a, c, guard, tough(), foe('u'), foe('gone', { status: 'fled' })]);
    expect(why(battle([a, tough()]), join('a'))).toBe('only in a fight on foot');
    expect(why(b, join('g'))).toBe('only operators do that');
    expect(why(b, join('c'))).toBe('not in melee');
    expect(why(b, join('a', 't', 3))).toBe('no such weapon');
    expect(['a', 'gone', 'nobody'].map((t) => why(b, join('a', t)))).toEqual(
      Array(3).fill('no such target'),
    );
    expect(why(b, strike('a'))).toBe('not in a gang');
    order(b, join('a'));
    expect(a.mainUsed).toBe(true);
    expect(b.log).toEqual(['a gangs up on t.']);
    expect(why(b, join('a', 'u'))).toBe('the Main action is spent');
    a.mainUsed = false;
    expect(why(b, join('a'))).toBe('already in the gang on them');
  });

  it('has room for four', () => {
    const b = onFoot([...crew(5), tough()]);
    for (const id of ['c0', 'c1', 'c2', 'c3']) order(b, join(id));
    expect(b.log.at(-1)).toBe('c0, c1, c2 and c3 gang up on t.');
    expect(why(b, join('c4'))).toBe('the gang on them is full');
    nth(b.combatants, 0).status = 'mortal';
    expect(why(b, join('c4'))).toBeNull();
  });

  it('ends for whoever falls, changes sides, or can’t reach, and with the foe', () => {
    const b = onFoot([...crew(4), tough({ band: 'melee' }), foe('u')]);
    const [one, two, three, four] = b.combatants as [Combatant, Combatant, Combatant, Combatant];
    for (const id of ['c0', 'c1', 'c2', 'c3']) order(b, join(id));
    one.status = 'mortal';
    two.weapons = [];
    three.blinded = true;
    order(b, { kind: 'move', actor: 'c3', toward: false });
    expect(gangOn(b, 't')).toEqual([four]);
    expect([one.team, two.team, three.team]).toEqual([undefined, undefined, undefined]);
    nth(b.combatants, 4).side = 'party';
    four.moveUsed = false;
    order(b, { kind: 'mark', actor: 'c3', target: 'u' });
    expect(four.team).toBeUndefined();
  });
});

describe('a gang’s attack', () => {
  it('has +2 to hit and +1 damage for each other one, as its odds say', () => {
    for (const n of [1, 2, 4]) {
      const b = onFoot([...crew(n), tough()]);
      const c = nth(b.combatants, n - 1);
      for (let i = 0; i < n; i++) order(b, join(`c${i}`));
      const odds = gangOdds(b, c);
      expect(odds?.hit).toBeCloseTo((7 + 2 * (n - 1)) / 20, 10);
      expect(odds?.damage).toMatchObject({ min: n, max: 8 });
      expect(odds?.damage.dice).toEqual([{ count: 1, sides: 8, modifier: n - 1 }]);
      const gang = Array<string>(n - 1).fill('x');
      agree(
        odds as NonNullable<typeof odds>,
        exactAttack(b, c, nth(c.weapons, 0), nth(b.combatants, n), { gang }),
      );
    }
  });

  it('is made by whoever is told to, once, and spends nothing more', () => {
    const b = onFoot([...crew(3), tough()]);
    for (const id of ['c0', 'c1', 'c2']) order(b, join(id));
    // 9 and the weapon’s 1 miss AC 15 without the other two’s 4.
    order(b, strike('c1'), scriptedRng([10, 3, 1]));
    expect(b.log.at(-1)).toBe('c1 hits t with Heavy Pistol for 5.');
    expect(b.events).toEqual([
      expect.objectContaining({ kind: 'hit', actor: 'c1', amount: 5, gang: ['c0', 'c2'] }),
    ]);
    expect(b.combatants.map((c) => c.team)).toEqual(Array(4).fill(undefined));
    expect(b.combatants.map((c) => nth(c.weapons, 0).loaded)).toEqual([8, 7, 8, 8]);
    expect(why(b, strike('c0'))).toBe('not in a gang');
  });

  it('can’t do more than the weapon’s usual most, burst and Traumatic Hit aside', () => {
    const rifle = weapon({ burst: true });
    const b = onFoot([...crew(4, { weapons: [rifle] }), tough({ traumaTarget: 6 })]);
    for (let i = 0; i < 4; i++) order(b, join(`c${i}`));
    expect(gangOdds(b, nth(b.combatants, 0), { burst: true })).toMatchObject({
      damage: { min: 6, max: 10 },
      notes: [{ kind: 'capped', most: 10 }],
    });
    order(b, strike('c0', true), scriptedRng([19, 7, 6]));
    // 7 and the three others’ help stop at 8; the burst’s 2 make 10, three times over.
    expect(b.log.at(-1)).toBe('c0 hits t with Heavy Pistol, a Traumatic Hit, for 30.');
    expect(rifle.loaded).toBe(5);
  });

  it('can’t fire a burst with a gun that has none, or too few rounds', () => {
    const b = onFoot([fighter('a'), tough()]);
    order(b, join('a'));
    expect(why(b, strike('a', true))).toBe('can’t fire a burst');
    const gun = nth(nth(b.combatants, 0).weapons, 0);
    gun.burst = true;
    expect(why(b, strike('a', true))).toBeNull();
    gun.loaded = 2;
    expect(why(b, strike('a', true))).toBe('can’t fire a burst');
    gun.loaded = 0;
    expect(why(b, strike('a'))).toBe('empty');
  });

  it('always tells with Shock, whatever its AC or armor, but against Total Defense', () => {
    const blades = { band: 'melee' as const, weapons: [knife({ hit: -20 })] };
    const safe = { ignoresMeleeShock: true, ignoresFirstShock: true, meleeAc: 25 };
    const miss = (n: number, patch: Partial<Combatant>) => {
      const b = onFoot([...crew(n, blades), tough({ band: 'melee', ...safe, ...patch })]);
      for (let i = 0; i < n; i++) order(b, join(`c${i}`));
      const shock = gangOdds(b, nth(b.combatants, 0))?.shock;
      order(b, strike('c0'), scriptedRng([2]));
      return [shock, 100 - nth(b.combatants, n).hp];
    };
    expect(miss(2, {})).toEqual([1, 1]);
    expect(miss(4, {})).toEqual([1, 1]);
    // No one else is swarming them.
    expect(miss(1, {})).toEqual([0, 0]);
    expect(miss(3, { totalDefense: true })).toEqual([0, 0]);
  });

  it('comes by itself as the turn ends, from whoever has the best odds', () => {
    const b = onFoot([
      fighter('weak'),
      fighter('best', { weapons: [weapon({ hit: 6, burst: true })] }),
      fighter('good', { weapons: [weapon({ hit: 5 })] }),
      tough(),
      foe('u', { hp: 100 }),
    ]);
    for (const id of ['weak', 'best', 'good']) order(b, join(id));
    expect(bestOf(b, 't')?.id).toBe('best');
    expect(bestOf(b, 'u')).toBeUndefined();
    finishTurn(b, scriptedRng([5, 4, 1]));
    expect(b.log.at(-1)).toBe('best hits t with Heavy Pistol for 6.');
    expect(b.turn).toBe('enemy');
    // No burst no one asked for.
    expect(nth(nth(b.combatants, 1).weapons, 0).loaded).toBe(7);
  });

  it('breaks equal odds by the harder hit, and makes one for each gang', () => {
    const big = weapon({ damage: { count: 1, sides: 12, modifier: 0 } });
    const b = onFoot([
      fighter('a'),
      fighter('big', { weapons: [big] }),
      fighter('c'),
      tough(),
      foe('u', { hp: 100, rangedAc: 1 }),
    ]);
    order(b, join('a'));
    order(b, join('big'));
    order(b, join('c', 'u'));
    finishTurn(b, scriptedRng([20, 1, 1, 10, 1, 1]));
    expect(b.log.slice(-2).map((l) => l.split(' ')[0])).toEqual(['big', 'c']);
  });

  it('is never led by someone who can no longer reach', () => {
    const b = onFoot([...crew(2), tough()]);
    order(b, join('c0'));
    order(b, join('c1'));
    nth(b.combatants, 0).blinded = true;
    expect(bestOf(b, 't')?.id).toBe('c1');
  });

  it('is off if its target has fallen first, and the fight can end on it', () => {
    const b = onFoot([...crew(2), tough({ hp: 1 }), foe('u', { hp: 1 })]);
    order(b, join('c0'));
    nth(b.combatants, 2).status = 'dead';
    const before = b.log.length;
    finishTurn(b, scriptedRng([]));
    expect(b.log).toHaveLength(before);
    const last = onFoot([...crew(1), tough({ hp: 1 })]);
    order(last, join('c0'));
    advance(last, scriptedRng([20, 4, 1, 3, 3]));
    expect(last.winner).toBe('party');
  });

  it('leaves the numbers of any other attack alone', () => {
    const b = onFoot([...crew(2), tough()]);
    const c = nth(b.combatants, 0);
    const plain = attackOdds(b, c, nth(c.weapons, 0), nth(b.combatants, 2));
    order(b, join('c1'));
    expect(attackOdds(b, c, nth(c.weapons, 0), nth(b.combatants, 2))).toEqual(plain);
    expect(gangOdds(b, c)).toBeNull();
  });
});
