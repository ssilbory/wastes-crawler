import { describe, expect, it } from 'vitest';
import { autoTurn, playSide } from '../../../../src/game/cwn/combat/ai.ts';
import { gangUp, holdFor, markFor, shieldFor } from '../../../../src/game/cwn/combat/crew-team.ts';
import type { Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { worthOf } from '../../../../src/game/cwn/combat/worth.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { battle, fighter, foe, knife, nth, weapon } from './helpers.ts';
import { low } from './spell-helpers.ts';
import { guard, onFoot, order, spot } from './team-helpers.ts';

// What auto-resolve does with Gang up, Shield a friend, Hold a shot, and Mark
// (docs/rules-adaptation.md, Chrome Wastes).
const hard = (ac: number, patch: Partial<Combatant> = {}) =>
  foe('t', { hp: 60, maxHp: 60, rangedAc: ac, meleeAc: ac, ...patch });
const shot = (actor: string) => ({ kind: 'attack', actor, weapon: 0, target: 't' }) as const;
const crew = (n: number, patch: Partial<Combatant> = {}) =>
  Array.from({ length: n }, (_, i) => fighter(`c${i}`, patch));

describe('ganging up on auto-resolve', () => {
  it('is for a foe single shots hardly ever hit', () => {
    const choice = (ac: number, n = 4) => {
      const list = crew(n);
      return gangUp(onFoot([...list, hard(ac)]), nth(list, 0), shot('c0')).kind;
    };
    expect([choice(10), choice(15), choice(20)]).toEqual(['attack', 'attack', 'gang-up']);
    expect(choice(20, 1)).toBe('attack');
  });

  it('goes on while the next one helps, up to four', () => {
    const list = crew(6);
    const b = onFoot([...list, hard(20)]);
    for (const c of list) {
      const a = gangUp(b, c, shot(c.id));
      if (a.kind === 'gang-up') order(b, a);
    }
    expect(list.filter((c) => c.team?.gang)).toHaveLength(4);
    const easy = crew(2);
    const other = onFoot([...easy, hard(10)]);
    order(other, { kind: 'gang-up', actor: 'c0', weapon: 0, target: 't' });
    expect(gangUp(other, nth(easy, 1), shot('c1')).kind).toBe('attack');
  });

  it('leaves out those who couldn’t reach, and lets the best shot lead', () => {
    const list = [fighter('best', { weapons: [weapon({ hit: 8 })] }), ...crew(3)];
    const b = onFoot([...list, fighter('blade', { weapons: [knife()] }), hard(20)]);
    expect(gangUp(b, nth(list, 0), shot('best')).kind).toBe('gang-up');
    const blades = onFoot([...crew(1), fighter('blade', { weapons: [knife()] }), hard(20)]);
    expect(gangUp(blades, nth(blades.combatants, 0), shot('c0')).kind).toBe('attack');
  });

  it('counts on no one whose gun another foe keeps from firing', () => {
    const held = fighter('held', { band: 'melee', weapons: [weapon({ twoHanded: true })] });
    const list = [...crew(1), held, hard(20), foe('u', { band: 'melee', weapons: [knife()] })];
    const b = onFoot(list);
    expect(gangUp(b, nth(list, 0), shot('c0')).kind).toBe('attack');
    expect(worthOf(b, { c: held, weapon: 0 }, nth(list, 2))).toBe(0);
  });

  it('strikes at the end of the side’s turn, with a burst if it can', () => {
    const gun = () => weapon({ burst: true });
    const b = onFoot([
      ...[0, 1, 2, 3].map((i) => fighter(`c${i}`, { weapons: [gun()] })),
      // Mindless, so there's no pinning it instead.
      hard(24, { mindless: true }),
      foe('u', { hp: 60, rangedAc: 40, mindless: true }),
    ]);
    playSide(b, low);
    expect(b.log).toContain('c0, c1, c2 and c3 gang up on t.');
    expect(b.combatants.map((c) => c.weapons[0]?.loaded)).toContain(5);
    expect(b.combatants.some((c) => c.team?.gang)).toBe(false);
  });

  it('is never without ground', () => {
    const b = battle([...crew(4), hard(24)]);
    playSide(b, low);
    expect(b.log.some((l) => /gang up|marks|holds/.test(l))).toBe(false);
  });
});

describe('shielding on auto-resolve', () => {
  const hurt = { hp: 3, maxHp: 30 };
  const strong = { hp: 30, maxHp: 30, ...guard(2, 2) };
  const plan = { r: { kind: 'rush', target: 'w' } } as const;
  const rusher = (patch: Partial<Combatant> = {}) =>
    foe('r', { weapons: [knife()], band: 'melee', skillBonus: 1, ...patch });

  it('is for a badly hurt friend a foe means to strike, by someone fit for it', () => {
    const choose = (
      s: Partial<Combatant>,
      w: Partial<Combatant>,
      plans: Parameters<typeof onFoot>[1] = { plans: plan },
      r = rusher(),
    ) => {
      const c = fighter('s', { ...strong, ...s });
      return shieldFor(onFoot([c, fighter('w', { ...hurt, ...w }), r], plans), c);
    };
    expect(choose({}, {})).toEqual({ kind: 'shield', actor: 's', target: 'w' });
    const unskilled = rusher({ skillBonus: undefined } as object);
    expect(choose({}, {}, { plans: plan }, unskilled)?.kind).toBe('shield');
    expect(choose({ hp: 10 }, {})).toBeNull();
    expect(choose({}, { hp: 15 })).toBeNull();
    expect(choose({}, { hp: 30, maxHp: 300 })).toBeNull();
    expect(choose({}, { status: 'mortal' })).toBeNull();
    expect(choose({}, {}, {})).toBeNull();
    expect(choose({}, {}, { plans: { r: { kind: 'rush', target: 's' } } })).toBeNull();
    expect(choose({}, {}, { plans: { r: { kind: 'move' } } })).toBeNull();
    expect(choose({}, {}, { plans: plan }, rusher({ status: 'dead' }))).toBeNull();
    expect(choose(guard(0), {}, { plans: plan }, rusher({ skillBonus: 6 }))).toBeNull();
  });

  it('is for gunfire only with Dermal Armor, and not for the price of their own cover', () => {
    const plans = { r: { kind: 'shoot', target: 'w', weapon: 0 } } as const;
    const gunman = rusher({ weapons: [weapon()], band: 'close' });
    const walls = [spot('mine'), spot('theirs'), spot('wide', { room: 2 })];
    const choose = (gunfire: boolean, s?: string, w?: string) => {
      const c = fighter('s', {
        ...strong,
        shielding: { brawn: 2, gunfire },
        ...(s && { spot: s }),
      });
      const ward = fighter('w', { ...hurt, ...(w && { spot: w }) });
      return shieldFor(onFoot([c, ward, gunman], { plans }, walls), c)?.kind;
    };
    expect([choose(false), choose(true)]).toEqual([undefined, 'shield']);
    expect(choose(true, 'mine')).toBeUndefined();
    expect(choose(true, 'mine', 'theirs')).toBeUndefined();
    expect(choose(true, 'mine', 'wide')).toBe('shield');
    expect(choose(true, 'wide', 'wide')).toBe('shield');
  });

  it('is only ever one they can make, of the next friend, or else they mark', () => {
    const plans = { q: { kind: 'rush', target: 'far' }, r: { kind: 'rush', target: 'w' } } as const;
    const list = (s: Partial<Combatant>) => [
      fighter('s', { ...strong, band: 'melee', ...s }),
      fighter('far', { ...hurt, band: 'far' }),
      fighter('w', { ...hurt, band: 'melee' }),
      rusher({ id: 'q', hp: 90 }),
      rusher({ hp: 90 }),
    ];
    const able = list({});
    expect(shieldFor(onFoot(able, { plans }), nth(able, 0))).toMatchObject({ target: 'w' });
    const unfit = list({ ...guard(0, 6), weapons: [knife()] });
    const b = onFoot(unfit, { plans });
    expect(shieldFor(b, nth(unfit, 0))).toBeNull();
    autoTurn(b, low, nth(unfit, 0));
    expect(b.log.at(-1)).toMatch(/^s marks /);
  });

  it('is done with the Move left after a shot', () => {
    const c = fighter('s', { ...strong, band: 'melee', weapons: [knife()] });
    const b = onFoot([c, fighter('w', { ...hurt, band: 'melee' }), rusher({ hp: 90 })], {
      plans: plan,
    });
    autoTurn(b, low, c);
    expect(c.team?.shield?.ward).toBe('w');
  });
});

describe('marking on auto-resolve', () => {
  it('is for the next friend with a shot to take', () => {
    const [a, c] = [fighter('a'), fighter('c')];
    const b = onFoot([a, c, hard(15)]);
    expect(markFor(b, a)).toEqual({ kind: 'mark', actor: 'a', target: 't' });
    order(b, { kind: 'mark', actor: 'a', target: 't' });
    expect(markFor(b, a)).toBeNull();
    delete nth(b.combatants, 2).markedBy;
    c.mainUsed = true;
    expect(markFor(b, a)).toBeNull();
    Object.assign(c, { mainUsed: false, band: 'melee', weapons: [knife()] });
    nth(b.combatants, 2).band = 'melee';
    expect(markFor(b, a)).toBeNull();
    c.weapons = [];
    expect(markFor(b, a)).toBeNull();
  });
});

describe('holding on auto-resolve', () => {
  const coming = { plans: { t: { kind: 'move' } } } as const;
  it('is for a loaded gun, with foes coming and none in reach', () => {
    const guns = [knife(), weapon({ loaded: 0 }), weapon({ hit: 2 }), weapon({ hit: 5 })];
    const a = fighter('a', { weapons: guns });
    expect(holdFor(onFoot([a, hard(15)], coming), a)).toEqual({
      ...{ kind: 'hold', actor: 'a', weapon: 3, target: null },
    });
    expect(holdFor(onFoot([a, hard(15)]), a)).toBeNull();
    expect(holdFor(onFoot([a, hard(15, { status: 'dead' })], coming), a)).toBeNull();
    a.weapons = [knife()];
    expect(holdFor(onFoot([a, hard(15)], coming), a)).toBeNull();
    a.weapons = [];
    expect(holdFor(onFoot([a, hard(15)], coming), a)).toBeNull();
  });

  it('comes before a walk toward them', () => {
    const near = weapon({ range: { normal: 5, max: 10 } });
    const a = fighter('a', { weapons: [near] });
    const b = onFoot([a, hard(15, { band: 'far', weapons: [knife()] })], coming);
    autoTurn(b, scriptedRng([]), a);
    expect([a.band, a.team?.hold]).toEqual(['close', { weapon: 0, until: null }]);
  });
});
