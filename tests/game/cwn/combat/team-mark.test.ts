import { describe, expect, it } from 'vitest';
import { attackOdds } from '../../../../src/game/cwn/combat/odds.ts';
import { beginTurn } from '../../../../src/game/cwn/combat/round.ts';
import type { Battle, Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { exactAttack } from './exact.ts';
import { battle, fighter, foe, knife, nth } from './helpers.ts';
import { agree } from './odds-helpers.ts';
import { low } from './spell-helpers.ts';
import { onFoot, order, why } from './team-helpers.ts';

// docs/rules-adaptation.md, Chrome Wastes: Mark, a house rule.
const mark = (actor: string, target = 't') => ({ kind: 'mark', actor, target }) as const;
const shoot = (actor: string, weapon = 0) =>
  ({ kind: 'attack', actor, weapon, target: 't' }) as const;
const tough = (patch: Partial<Combatant> = {}) =>
  foe('t', { hp: 100, maxHp: 100, rangedAc: 15, meleeAc: 15, traumaTarget: 99, ...patch });
const hits = (b: Battle, who: number, w = 0) => {
  const c = nth(b.combatants, who);
  return attackOdds(b, c, nth(c.weapons, w), b.combatants.find((x) => x.id === 't') as Combatant)
    ?.hit;
};

describe('a mark', () => {
  it('takes the Move action and eyes, and there is one at most', () => {
    const [a, c] = [fighter('a'), fighter('c')];
    const b = onFoot([a, c, tough()]);
    expect(why(battle([a, tough()]), mark('a'))).toBe('only in a fight on foot');
    expect(why(b, mark('a', 'c'))).toBe('no such target');
    a.blinded = true;
    expect(why(b, mark('a'))).toBe('blinded');
    a.blinded = false;
    order(b, mark('a'));
    expect([a.moveUsed, a.mainUsed, b.log]).toEqual([true, false, ['a marks t.']]);
    expect(why(b, mark('a'))).toBe('the Move action is spent');
    expect(why(b, mark('c'))).toBe('already marked');
  });

  it('gives the next friend to shoot +1, hit or miss, as the odds say', () => {
    const b = onFoot([fighter('a'), fighter('c'), tough()]);
    const [, c, t] = b.combatants as [Combatant, Combatant, Combatant];
    const before = hits(b, 1) as number;
    order(b, mark('a'));
    expect(hits(b, 1)).toBeCloseTo(before + 0.05, 10);
    const odds = attackOdds(b, c, nth(c.weapons, 0), t);
    agree(odds as NonNullable<typeof odds>, exactAttack(b, c, nth(c.weapons, 0), t));
    // Never for whoever made it, whose shot leaves it there.
    expect(hits(b, 0)).toBe(before);
    order(b, shoot('a'), low);
    expect(t.markedBy).toBe('a');
    order(b, shoot('c'), low);
    expect([t.markedBy, hits(b, 1)]).toEqual([undefined, before]);
  });

  it('is for shots, not blows', () => {
    const c = fighter('c', { band: 'melee', weapons: [knife()] });
    const b = onFoot([fighter('a'), c, tough({ band: 'melee' })]);
    const before = hits(b, 1);
    order(b, mark('a'));
    expect(hits(b, 1)).toBe(before);
    order(b, shoot('c'), low);
    expect(nth(b.combatants, 2).markedBy).toBe('a');
  });

  it('is gone at the marker’s next turn, or when they or the foe fall or change sides', () => {
    const after = (change: (a: Combatant, t: Combatant) => void) => {
      const b = onFoot([fighter('a'), fighter('c'), tough(), foe('u')]);
      const [a, , t] = b.combatants as [Combatant, Combatant, Combatant];
      order(b, mark('a'));
      change(a, t);
      order(b, { kind: 'total-defense', actor: 'c' }, low);
      return t.markedBy;
    };
    expect(after(() => undefined)).toBe('a');
    expect(after((a) => (a.status = 'mortal'))).toBeUndefined();
    expect(after((_, t) => (t.status = 'fled'))).toBeUndefined();
    expect(after((_, t) => (t.side = 'party'))).toBeUndefined();
    const b = onFoot([fighter('a'), tough()]);
    order(b, mark('a'));
    beginTurn(b, 'enemy');
    expect(nth(b.combatants, 1).markedBy).toBe('a');
    beginTurn(b, 'party');
    expect(nth(b.combatants, 1).markedBy).toBeUndefined();
  });

  it('helps no one once the marker is down, even before it is cleared', () => {
    const b = onFoot([fighter('a'), fighter('c'), tough()]);
    const before = hits(b, 1);
    order(b, mark('a'));
    nth(b.combatants, 0).status = 'mortal';
    expect(hits(b, 1)).toBe(before);
    nth(b.combatants, 2).markedBy = 'nobody';
    expect(hits(b, 1)).toBe(before);
  });
});
