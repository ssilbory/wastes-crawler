import { describe, expect, it } from 'vitest';
import { advance } from '../../../../src/game/cwn/combat/ai.ts';
import { heldAct } from '../../../../src/game/cwn/combat/hacking.ts';
import type { Battle, Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { battle, fighter, foe, knife, nth, weapon } from './helpers.ts';
import { spiritTraits } from './odds-helpers.ts';
import { high, low, s } from './spell-helpers.ts';
import { onFoot, order, why } from './team-helpers.ts';

// docs/rules-adaptation.md, Chrome Wastes: Hold a shot (vendor/cwn-srd/ 2.4.4 Hold An Action).
const hold = (actor: string, target: string | null = null, w = 0) =>
  ({ kind: 'hold', actor, weapon: w, target }) as const;
const tough = { hp: 200, maxHp: 200, traumaTarget: 99 };
const said = (b: Battle, text: string) => b.log.findIndex((l) => l.startsWith(text));
/** The crew's turn ends and the foes take theirs. */
const foesGo = (b: Battle, rng = low) => advance(b, rng);

describe('holding an attack', () => {
  it('takes both actions, a loaded weapon in hand, and a trigger', () => {
    const a = fighter('a', { weapons: [weapon(), weapon({ loaded: 0 }), knife()] });
    const b = onFoot([a, foe('t'), foe('gone', { status: 'fled' })]);
    expect(why(battle([a]), hold('a'))).toBe('only in a fight on foot');
    expect(why(b, hold('a', null, 1))).toBe('empty');
    expect(why(b, hold('a', null, 5))).toBe('no such weapon');
    for (const t of ['a', 'gone', 'nobody']) expect(why(b, hold('a', t))).toBe('no such target');
    expect([why(b, hold('a', null, 2)), why(b, hold('a', 't'))]).toEqual([null, null]);
    order(b, hold('a', 't'));
    expect(a).toMatchObject({ moveUsed: true, mainUsed: true });
    expect(b.log).toEqual(['a holds Heavy Pistol until t acts.']);
    expect(why(b, hold('a'))).toBe('the Main action is spent');
    a.mainUsed = false;
    expect(why(b, hold('a'))).toBe('the Move action is spent');
    a.moveUsed = false;
    order(b, hold('a'));
    expect(b.log.at(-1)).toBe('a holds Heavy Pistol until a foe comes closer.');
  });
});

describe('a shot held for one foe', () => {
  it('goes off just before that foe acts, and not for the others', () => {
    const b = onFoot([fighter('a', tough), foe('t', tough), foe('u', tough)]);
    order(b, hold('a', 'u'));
    foesGo(b);
    const at = said(b, 'a was holding for this: u acts.');
    expect(at).toBeGreaterThan(said(b, 't misses a'));
    expect(b.log[at + 1]).toBe('a misses u with Heavy Pistol.');
    expect(said(b, 'u misses a')).toBeGreaterThan(at);
    expect(b.events).toMatchObject([
      { actor: 't' },
      { actor: 'a', target: 'u', held: true },
      { actor: 'u' },
    ]);
    expect(nth(nth(b.combatants, 0).weapons, 0).loaded).toBe(7);
  });

  it('stops a foe it drops', () => {
    const b = onFoot([fighter('a'), foe('t', { hp: 1 }), foe('u', { ...tough, fixed: true })]);
    order(b, hold('a', 't'));
    foesGo(b, s([20, 8, 1], low));
    expect(said(b, 'a hits t')).toBeGreaterThan(0);
    expect(b.log.some((l) => l.startsWith('t misses'))).toBe(false);
  });

  it('is lost if the foe falls first, or never acts, or can’t be reached', () => {
    const kept = (patch: Partial<Combatant>, gun = {}) => {
      const a = fighter('a', { ...tough, weapons: [weapon(gun)] });
      const b = onFoot([a, foe('t', { ...tough }), foe('u', tough)]);
      order(b, hold('a', 't'));
      Object.assign(nth(b.combatants, 1), patch);
      foesGo(b);
      expect(said(b, 'a was holding')).toBe(-1);
      expect(b.turn).toBe('party');
      expect(nth(a.weapons, 0).loaded).toBe(8);
      return a.team;
    };
    expect(kept({ status: 'fled' }, {})).toBeUndefined();
    expect(kept({ band: 'far', fixed: true }, { range: { normal: 5, max: 10 } })).toBeUndefined();
  });

  it('is lost with the operator', () => {
    const a = fighter('a', { hp: 1 });
    const b = onFoot([a, fighter('c', tough), foe('t', tough), foe('u', tough)]);
    order(b, hold('a', 'u'));
    a.status = 'mortal';
    foesGo(b);
    expect([said(b, 'a was holding'), a.team]).toEqual([-1, undefined]);
  });

  it('goes off with others held for the same foe, in the order they stand, while it is up', () => {
    const b = onFoot([fighter('a'), fighter('c'), foe('t', tough), foe('u', tough)]);
    order(b, hold('c', 't'));
    order(b, hold('a', 't'));
    foesGo(b);
    expect(b.log.filter((l) => l.includes('was holding')).map((l) => l[0])).toEqual(['a', 'c']);
    const one = onFoot([fighter('a'), fighter('c'), foe('t', { hp: 1 }), foe('u', tough)]);
    order(one, hold('a', 't'));
    order(one, hold('c', 't'));
    foesGo(one, s([20, 8, 1], low));
    expect(one.log.filter((l) => l.includes('was holding'))).toHaveLength(1);
  });
});

describe('a shot held for a spirit or a machine', () => {
  const spirit = (patch: Partial<Combatant> = {}) =>
    foe('t', { ...tough, kind: 'spirit', spirit: spiritTraits(), band: 'close', ...patch });

  it('goes off before a spirit acts, and may end it', () => {
    const b = onFoot([fighter('a', tough), spirit({ weapons: [weapon()] }), foe('u', tough)]);
    order(b, hold('a', 't'));
    foesGo(b);
    expect(said(b, 't misses a')).toBeGreaterThan(said(b, 'a was holding for this: t acts.'));
    const still = foe('u', { ...tough, fixed: true, weapons: [] });
    const one = onFoot([fighter('a', tough), spirit({ hp: 1 }), still]);
    order(one, hold('a', 't'));
    foesGo(one, s([20, 8, 1], low));
    expect(said(one, 'a hits t')).toBeGreaterThan(-1);
    expect(said(one, 't misses')).toBe(-1);
  });

  it('goes off as a spirit closes in', () => {
    const come = (hp: number, faces: number[]) => {
      const t = spirit({ hp, weapons: [knife()] });
      const b = onFoot([fighter('a', tough), t, foe('u', { ...tough, fixed: true, weapons: [] })]);
      order(b, hold('a'));
      foesGo(b, s(faces, low));
      expect(said(b, 'a was holding for this: t comes closer.')).toBeGreaterThan(-1);
      return t.band;
    };
    expect([come(200, []), come(1, [20, 8, 1])]).toEqual(['melee', 'close']);
  });

  it('goes off before a machine that a foe holds acts', () => {
    const go = (hp: number, faces: number[]) => {
      const m = foe('m', { ...tough, hp, kind: 'machine', hijackedBy: 'u', order: 'a' });
      const b = onFoot([fighter('a', tough), m, foe('u', tough)], { turn: 'enemy' });
      nth(b.combatants, 0).team = { hold: { weapon: 0, until: 'm' } };
      heldAct(b, s(faces, low), 'enemy');
      expect(b.log[0]).toBe('a was holding for this: m acts.');
      return said(b, 'm misses a') > 0;
    };
    expect([go(200, []), go(1, [20, 8, 1])]).toEqual([true, false]);
  });
});

describe('a shot held for whoever comes closer', () => {
  it('goes off as a foe moves in, once it is in reach', () => {
    const r = foe('r', { ...tough, weapons: [knife()] });
    const b = onFoot([fighter('a', tough), r]);
    order(b, hold('a'));
    foesGo(b);
    const at = said(b, 'a was holding for this: r comes closer.');
    expect(at).toBeGreaterThan(-1);
    expect(said(b, 'r moves in')).toBeGreaterThan(at);
  });

  it('isn’t for foes who stay where they are', () => {
    const b = onFoot([fighter('a', tough), foe('t', { ...tough, fixed: true })]);
    order(b, hold('a'));
    foesGo(b);
    expect(said(b, 'a was holding')).toBe(-1);
  });

  it('drops a rusher before the blow', () => {
    const r = foe('r', { hp: 1, weapons: [knife()] });
    const a = fighter('a');
    const b = onFoot([a, r]);
    order(b, hold('a'));
    foesGo(b, high);
    expect([b.winner, a.hp]).toEqual(['party', 10]);
  });
});
