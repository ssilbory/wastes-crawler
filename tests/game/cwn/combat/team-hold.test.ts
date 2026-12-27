import { describe, expect, it } from 'vitest';
import { advance } from '../../../../src/game/cwn/combat/ai.ts';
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
    const comes = foe('t', { weapons: [knife()] });
    const b = onFoot([a, comes, foe('gone', { status: 'fled' })]);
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

  it('goes off before a drone the Warden holds fires, and may stop it', () => {
    const go = (hp: number, faces: number[]) => {
      const d = foe('d', { ...tough, hp, kind: 'drone', hijackedBy: 'warden' });
      const b = onFoot([fighter('a', tough), foe('u', tough), d], { warden: { skill: 0, int: 0 } });
      order(b, hold('a', 'd'));
      foesGo(b, s(faces, low));
      expect(said(b, 'a was holding for this: d acts.')).toBeGreaterThan(-1);
      return said(b, 'd misses a') > said(b, 'a was holding');
    };
    expect([go(200, []), go(1, [20, 8, 1])]).toEqual([true, false]);
  });

  it('goes off before a foe acts who isn’t itself', () => {
    const go = (patch: (t: Combatant) => void, does: string, hp = 200, faces: number[] = []) => {
      const t = foe('t', { ...tough, hp });
      const b = onFoot([fighter('a', tough), t, foe('u', tough)]);
      order(b, hold('a', 't'));
      patch(t);
      foesGo(b, s(faces, low));
      expect(said(b, 'a was holding for this: t acts.')).toBeGreaterThan(-1);
      return said(b, does) > said(b, 'a was holding');
    };
    const compelled = (t: Combatant) => void (t.spell.compelled = 'attack-ally');
    const deluded = (t: Combatant) => void (t.deluded = true);
    expect(go(compelled, 't turns on u.')).toBe(true);
    expect(go(compelled, 't turns on u.', 1, [20, 8, 1])).toBe(false);
    expect(go(deluded, 't fires at nothing.')).toBe(true);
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

describe('a held blow', () => {
  const blade = (patch: Partial<Combatant> = {}) => ({ ...tough, weapons: [knife()], ...patch });
  /** What was said of these, in the order it was. */
  const inOrder = (b: Battle, ...texts: string[]) => {
    const at = texts.map((t) => said(b, t));
    expect(at).not.toContain(-1);
    expect(at).toEqual([...at].sort((x, y) => x - y));
  };

  it('is struck as a foe steps into melee, before its own', () => {
    for (const until of [null, 'r']) {
      const b = onFoot([fighter('a', blade({ band: 'melee' })), foe('r', blade())]);
      order(b, hold('a', until));
      expect(b.log).toEqual([`a holds Knife until ${until ?? 'a foe'} comes within reach.`]);
      foesGo(b);
      const held = 'a was holding for this: r comes within reach.';
      inOrder(b, 'r moves in to melee', held, 'a misses r', 'r misses a');
    }
  });

  it('is struck as a foe pulls whoever holds it into melee, from either band', () => {
    for (const band of ['melee', 'close'] as const) {
      const b = onFoot([fighter('a', blade()), foe('r', blade({ band }))]);
      order(b, hold('a'));
      foesGo(b);
      inOrder(b, 'r closes with a.', 'a was holding for this: r comes', 'a misses r', 'r misses a');
    }
  });

  it('comes after a shot held for the same foe, which is fired before it closes', () => {
    const b = onFoot([
      fighter('a', blade()),
      fighter('g', tough),
      foe('r', blade({ band: 'melee' })),
    ]);
    order(b, hold('a'));
    order(b, hold('g'));
    b.plans = { r: { kind: 'rush', target: 'a' } };
    foesGo(b);
    inOrder(b, 'g was holding for this: r comes closer.', 'r closes with a.', 'a was holding');
  });

  it('is struck before a chosen foe in reach acts', () => {
    const b = onFoot([fighter('a', blade({ band: 'melee' })), foe('r', blade({ band: 'melee' }))]);
    order(b, hold('a', 'r'));
    expect(b.log).toEqual(['a holds Knife until r acts.']);
    foesGo(b);
    inOrder(b, 'a was holding for this: r acts.', 'a misses r', 'r misses a');
  });

  it('stops a foe it drops, who pulls no one else in', () => {
    const c = fighter('c', tough);
    const still = foe('u', { ...tough, fixed: true, weapons: [] });
    const go = (band: Combatant['band']) => {
      const a = fighter('a', blade({ band }));
      const b = onFoot([a, c, foe('r', blade({ hp: 1 })), still]);
      order(b, hold('a', 'r'));
      b.plans = { r: { kind: 'rush', target: band === 'melee' ? 'c' : 'a' } };
      foesGo(b, s([20, 4, 1], low));
      expect(said(b, 'a hits r')).toBeGreaterThan(-1);
      expect(said(b, 'r misses')).toBe(-1);
      return c.band;
    };
    expect([go('melee'), go('close')]).toEqual(['close', 'close']);
  });

  it('is struck as a spirit comes in', () => {
    const wolf = foe('w', blade({ kind: 'spirit', spirit: spiritTraits(), band: 'close' }));
    const b = onFoot([fighter('a', blade({ band: 'melee' })), wolf, foe('u', tough)]);
    order(b, hold('a'));
    foesGo(b);
    inOrder(b, 'w closes to melee range.', 'a was holding for this: w comes within reach.');
  });

  it('can’t be held where no foe will ever come within reach', () => {
    const no = 'no foe will come to blows';
    const can = (a: Partial<Combatant>, r: Partial<Combatant>, until: string | null = null) =>
      why(onFoot([fighter('a', blade(a)), foe('r', { ...tough, ...r })]), hold('a', until));
    const melee = { band: 'melee' } as const;
    const knifed = { weapons: [knife()] };
    const spirit = { kind: 'spirit', spirit: spiritTraits() } as const;
    expect([can({}, knifed), can(melee, knifed)]).toEqual([null, null]);
    expect(can({ band: 'far' }, knifed)).toBe(no);
    expect(can({}, {})).toBe(no);
    expect(can({}, {}, 'r')).toBe('r won’t come to blows');
    expect(can(melee, { ...knifed, fixed: true })).toBe(no);
    expect(can(melee, { ...knifed, kind: 'drone' })).toBe(no);
    expect(can(melee, { ...knifed, status: 'fled' })).toBe(no);
    const snared = { ...foe('x').spell, snared: true };
    expect(can(melee, { ...knifed, spell: snared })).toBe(no);
    // Bare hands never pull anyone in, but they do step in.
    const fists = { weapons: [knife({ id: 'unarmed-attack' })] };
    expect([can({}, fists), can(melee, fists)]).toEqual([no, null]);
    // Those already in melee come no closer, though one of them can still be waited for.
    expect([can(melee, { ...knifed, ...melee }), can(melee, melee, 'r')]).toEqual([no, null]);
    // Spirits step in, but pull no one after them.
    expect([can(melee, { ...knifed, ...spirit }), can({}, { ...knifed, ...spirit })]).toEqual([
      null,
      no,
    ]);
    const form = { spirit: { ...spiritTraits(), form: 'spirit' }, kind: 'spirit' } as const;
    expect(can(melee, { ...knifed, ...form })).toBe(no);
  });
});

describe('foes who lose their turn to a held shot', () => {
  it('do nothing once they have fled', () => {
    const a = fighter('a', tough);
    const u = foe('u', { ...tough, weapons: [knife()], band: 'melee' });
    const b = onFoot([a, foe('t', { hp: 1 }), u]);
    order(b, hold('a', 't'));
    b.plans = { u: { kind: 'rush', target: 'a' } };
    foesGo(b, s([20, 8, 1], high));
    expect([u.status, b.winner, a.band]).toEqual(['fled', 'party', 'close']);
    expect(b.log.filter((l) => l.startsWith('u '))).toEqual(['u breaks and runs.']);
  });

  it('don’t change plans', () => {
    const b = onFoot([fighter('a', tough), foe('t', { hp: 1 }), foe('u', tough)]);
    order(b, hold('a', 't'));
    b.plans = { u: { kind: 'rush', target: 'a' } };
    foesGo(b, s([20, 8, 1], high));
    expect(b.log.some((l) => l.includes('changes plans'))).toBe(false);
  });
});

describe('a blow held for a spirit', () => {
  const refused = (patch: Partial<Combatant>) => {
    const a = fighter('a', { band: 'melee', weapons: [knife()] });
    const t = foe('t', { kind: 'spirit', spirit: spiritTraits(), weapons: [knife()], ...patch });
    return why(onFoot([a, t]), hold('a', 't'));
  };

  it('is refused where the spirit would shoot instead, or is too far to arrive in time', () => {
    expect(refused({ band: 'close' })).toBeNull();
    const wont = 't won’t come to blows';
    expect(refused({ band: 'far' })).toBe(wont);
    expect(refused({ band: 'close', weapons: [knife(), weapon()] })).toBe(wont);
    expect(refused({ band: 'close', weapons: [] })).toBe(wont);
  });
});
