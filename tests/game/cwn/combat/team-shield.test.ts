import { describe, expect, it } from 'vitest';
import { autoTurn } from '../../../../src/game/cwn/combat/ai.ts';
import { attack } from '../../../../src/game/cwn/combat/attack.ts';
import { attackOdds } from '../../../../src/game/cwn/combat/odds.ts';
import { beginTurn } from '../../../../src/game/cwn/combat/round.ts';
import { shieldsOf } from '../../../../src/game/cwn/combat/team.ts';
import type { Battle, Combatant, CombatWeapon } from '../../../../src/game/cwn/combat/types.ts';
import { shieldChance } from '../../../../src/rules/cwn/team.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { battle, fighter, foe, knife, nth, weapon } from './helpers.ts';
import { low } from './spell-helpers.ts';
import { guard, onFoot, order, spot, why } from './team-helpers.ts';

// docs/rules-adaptation.md, Chrome Wastes: Shield a friend (vendor/cwn-srd/ 2.4.4 Screen an Ally).
const stand = (actor = 's', target = 'w') => ({ kind: 'shield', actor, target }) as const;
const melee = { band: 'melee' } as const;
const brute = (id: string, patch: Partial<Combatant> = {}) =>
  foe(id, { band: 'melee', weapons: [knife()], skillBonus: 1, hp: 50, maxHp: 50, ...patch });
const strikeAt = (b: Battle, from: Combatant, faces: number[], w: CombatWeapon = knife()) =>
  attack(b, scriptedRng(faces), from, w, b.combatants.find((c) => c.id === 'w') as Combatant);
const WIN = [1, 1, 6, 6];
const LOSE = [6, 6, 1, 1];

/** Someone shielding a friend from foes in melee, in force. */
function screen(stab: number, foes: Combatant[], patch: Partial<Combatant> = {}) {
  const s = fighter('s', { ...melee, hp: 50, maxHp: 50, ...guard(stab), ...patch });
  const w = fighter('w', { ...melee, hp: 50, maxHp: 50 });
  const b = onFoot([s, w, ...foes]);
  order(b, stand());
  return { b, s, w };
}

describe('standing by a friend', () => {
  it('takes a combat skill of 1, the Move action, and a friend up and near', () => {
    const s = fighter('s', guard(0));
    const w = fighter('w');
    const b = onFoot([s, w, foe('t'), fighter('down', { status: 'mortal' })]);
    expect(why(battle([s, w]), stand())).toBe('only in a fight on foot');
    expect(why(b, stand())).toBe('it takes a combat skill of 1');
    s.skills = { heal: 3 };
    expect(why(b, stand())).toBe('it takes a combat skill of 1');
    s.skills = { shoot: 0, punch: 1 };
    expect(why(b, stand())).toBeNull();
    for (const t of ['s', 't', 'down', 'nobody'])
      expect(why(b, stand('s', t))).toBe('no friend to shield');
    order(b, stand());
    expect([s.moveUsed, s.mainUsed, b.log]).toEqual([true, false, ['s shields w.']]);
    expect(why(b, stand())).toBe('the Move action is spent');
    s.moveUsed = false;
    expect(why(b, stand())).toBe('already shielding them');
  });

  it('goes one band to them, not two, and not held fast', () => {
    const s = fighter('s', { band: 'far', ...guard(1) });
    const w = fighter('w', melee);
    const b = onFoot([s, w, foe('t')]);
    expect(why(b, stand())).toBe('too far away');
    w.band = 'close';
    s.fixed = true;
    expect(why(b, stand())).toBe('held fast');
    s.fixed = false;
    s.spell.snared = { by: 't', until: 9 } as unknown as typeof s.spell.snared;
    expect(why(b, stand())).toBe('held fast');
    s.spell.snared = null as unknown as typeof s.spell.snared;
    order(b, stand());
    expect([s.band, shieldsOf(b, w)]).toEqual(['close', [s]]);
  });

  it('draws a free blow on the way out of melee, and is over if that fells them', () => {
    const leave = (faces: number[]) => {
      const s = fighter('s', { ...melee, ...guard(1) });
      const b = onFoot([s, fighter('w', { hp: 50 }), brute('t'), foe('u')]);
      order(b, stand(), scriptedRng(faces));
      return { s, b };
    };
    expect(leave([1]).s).toMatchObject({ band: 'close', team: { shield: { ward: 'w' } } });
    const fell = leave([20, 4, 6, ...Array<number>(6).fill(1)]);
    if (fell.s.status !== 'up') expect(fell.s.team).toBeUndefined();
  });

  it('gives up their cover, unless both are behind the same piece', () => {
    const walls = [spot('mine'), spot('theirs'), spot('wide', { room: 2 })];
    const go = (from: string | undefined, to: string | undefined) => {
      const s = fighter('s', { ...guard(1), ...(from && { spot: from, cover: true }) });
      const w = fighter('w', to ? { spot: to, cover: true } : {});
      order(onFoot([s, w, foe('t')], {}, walls), stand());
      return s.spot;
    };
    expect(go('mine', undefined)).toBeUndefined();
    expect(go('mine', 'theirs')).toBeUndefined();
    expect(go('mine', 'wide')).toBe('wide');
    expect(go('wide', 'wide')).toBe('wide');
  });
});

describe('a blow at someone shielded', () => {
  it('is on whoever shields them if they win the check, and says so in order', () => {
    const { b, s, w } = screen(1, [brute('t')]);
    strikeAt(b, nth(b.combatants, 2), [...WIN, 15, 3, 1]);
    expect([s.hp, w.hp]).toEqual([47, 50]);
    expect(b.log.slice(-2)).toEqual(['s steps in front of w.', 't hits s with Knife for 3.']);
    expect(b.events).toEqual([
      expect.objectContaining({ kind: 'hit', actor: 't', target: 's', ward: 'w' }),
    ]);
  });

  it('lands if they lose it, and one check holds for all of that foe’s blows', () => {
    const { b, s, w } = screen(2, [brute('t')]);
    const t = nth(b.combatants, 2);
    strikeAt(b, t, [...LOSE, 15, 3, 1]);
    strikeAt(b, t, [15, 2, 1]);
    expect([s.hp, w.hp]).toEqual([50, 45]);
    expect(b.log.filter((l) => l === 't gets past s to w.')).toHaveLength(1);
    expect(nth(b.events ?? [], 0)).not.toHaveProperty('ward');
    const won = screen(2, [brute('t')]);
    const again = nth(won.b.combatants, 2);
    strikeAt(won.b, again, [...WIN, 15, 3, 1]);
    strikeAt(won.b, again, [15, 2, 1]);
    expect([won.s.hp, won.w.hp]).toEqual([45, 50]);
  });

  it('can be met from as many attackers a round as their skill', () => {
    const { b, s, w } = screen(2, [brute('t'), brute('u'), brute('v')]);
    const [, , t, u, v] = b.combatants as [Combatant, Combatant, Combatant, Combatant, Combatant];
    strikeAt(b, t, [...LOSE, 15, 3, 1]);
    strikeAt(b, u, [...WIN, 15, 3, 1]);
    expect(attackOdds(b, v, knife(), w)?.notes.some((n) => n.kind === 'shielded')).toBe(false);
    strikeAt(b, v, [15, 3, 1]);
    expect([s.hp, w.hp]).toEqual([47, 44]);
  });

  it('is told to the attacker in its odds, before the check and after', () => {
    const { b, w } = screen(1, [brute('t')], { shielding: { brawn: 1, gunfire: false } });
    const t = nth(b.combatants, 2);
    const note = () => attackOdds(b, t, knife(), w)?.notes.find((n) => n.kind === 'shielded');
    expect(note()).toEqual({ kind: 'shielded', by: ['s'], chance: shieldChance(1, [2]) });
    strikeAt(b, t, [...WIN, 1]);
    expect(note()).toEqual({ kind: 'shielded', by: ['s'], chance: 1 });
    const lost = screen(1, [brute('t', { skillBonus: undefined } as object)]);
    const u = nth(lost.b.combatants, 2);
    const odds = attackOdds(lost.b, u, knife(), lost.w)?.notes.find((n) => n.kind === 'shielded');
    expect(odds).toMatchObject({ chance: shieldChance(0, [1]) });
    strikeAt(lost.b, u, [...LOSE, 1]);
    expect(attackOdds(lost.b, u, knife(), lost.w)?.notes).not.toContainEqual(
      expect.objectContaining({ kind: 'shielded' }),
    );
  });

  it('stops gunfire only for someone with Dermal Armor', () => {
    for (const gunfire of [false, true]) {
      const { b, s, w } = screen(1, [foe('t', { hp: 50 })], guard(1, 0, gunfire));
      const t = nth(b.combatants, 2);
      strikeAt(b, t, [...(gunfire ? WIN : []), 15, 3, 1], weapon());
      expect([s.hp, w.hp]).toEqual(gunfire ? [47, 50] : [50, 47]);
    }
  });

  it('goes to the worst roll of several who win, and a friend’s own blow is never met', () => {
    const { b, s, w } = screen(1, [brute('t')]);
    const two = fighter('two', { ...melee, hp: 50, ...guard(1) });
    b.combatants.push(two);
    order(b, stand('two'));
    strikeAt(b, nth(b.combatants, 2), [1, 1, 6, 6, 3, 3, 15, 3, 1]);
    expect([s.hp, w.hp, two.hp]).toEqual([50, 50, 47]);
    strikeAt(b, s, [15, 3, 1]);
    expect(w.hp).toBe(47);
  });
});

describe('the end of a shield', () => {
  it('comes with the operator’s next turn', () => {
    const { b, s } = screen(1, [brute('t')]);
    beginTurn(b, 'enemy');
    expect(s.team).toBeDefined();
    beginTurn(b, 'party');
    expect(s.team).toBeUndefined();
  });

  it('comes when either falls, changes sides, or goes to another band', () => {
    const over = (change: (s: Combatant, w: Combatant) => void) => {
      const { b, s, w } = screen(1, [brute('t')]);
      change(s, w);
      order(b, { kind: 'total-defense', actor: fallback(b) });
      return s.team;
    };
    const fallback = (b: Battle) => {
      b.combatants.push(fighter('other'));
      return 'other';
    };
    expect(over((s) => (s.status = 'mortal'))).toBeUndefined();
    expect(over((_, w) => (w.status = 'mortal'))).toBeUndefined();
    expect(over((s) => (s.side = 'enemy'))).toBeUndefined();
    expect(over((_, w) => (w.band = 'far'))).toBeUndefined();
  });

  it('comes when they move off, even to cover by the friend', () => {
    const s = fighter('s', guard(1));
    const w = fighter('w');
    const b = onFoot([s, w, foe('t')], {}, [spot('wall')]);
    order(b, stand());
    s.moveUsed = false;
    order(b, { kind: 'take-spot', actor: 's', spot: 'wall' });
    expect([s.team, s.spot]).toEqual([undefined, 'wall']);
  });

  it('isn’t a rusher closing in: both go into melee together', () => {
    const s = fighter('s', { hp: 30, maxHp: 30, ...guard(1) });
    const w = fighter('w', { hp: 30, maxHp: 30 });
    const r = foe('r', { weapons: [knife()] });
    const b = onFoot([s, w, r]);
    order(b, stand());
    b.turn = 'enemy';
    b.plans = { r: { kind: 'rush', target: 'w' } };
    autoTurn(b, low, r);
    expect([s.band, w.band, r.band]).toEqual(['melee', 'melee', 'melee']);
    // The foe rolls 2 and no bonus, the shield 2 and 1.
    expect(b.log).toContain('s steps in front of w.');
  });
});
