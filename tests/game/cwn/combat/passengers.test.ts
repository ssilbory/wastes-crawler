import { describe, expect, it } from 'vitest';
import { act, whyNot } from '../../../../src/game/cwn/combat/actions.ts';
import { autoResolve, playSide } from '../../../../src/game/cwn/combat/ai.ts';
import { attack, foesOf } from '../../../../src/game/cwn/combat/attack.ts';
import { passengerCombatant } from '../../../../src/game/cwn/combat/foes.ts';
import { hurt, living } from '../../../../src/game/cwn/combat/harm.ts';
import { beginTurn, checkWinner } from '../../../../src/game/cwn/combat/round.ts';
import { bestAttack, bestMount, bestPrey } from '../../../../src/game/cwn/combat/targeting.ts';
import type { Combatant, MageKit } from '../../../../src/game/cwn/combat/types.ts';
import type { Npc } from '../../../../src/data/schemas/cwn/index.ts';
import { chipOf } from '../../../../src/render/cwn-field.ts';
import { actorsOf } from '../../../../src/render/cwn-turn.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { cwn } from '../fixture.ts';
import { scriptedRng, scriptedThen } from '../../../helpers/scripted-rng.ts';
import { THUG } from '../wastes/passenger-helpers.ts';
import { battle, fighter, knife, nth, weapon } from './helpers.ts';
import { caster } from './spell-helpers.ts';

const thug = cwn.npcs.find((n) => n.id === THUG) as Npc;
const rider = (patch: Partial<Combatant> = {}): Combatant => ({
  ...passengerCombatant(cwn, thug, { id: 'p', name: 'Pat', hp: 1 }, 'close'),
  ...patch,
});
const foe = (patch: Partial<Combatant> = {}) =>
  fighter('foe', { side: 'enemy', kind: 'npc', ...patch });
const car = (patch: Partial<Combatant> = {}) => fighter('rig', { kind: 'vehicle', ...patch });

describe('a passenger in a fight (Sam’s call, Passengers)', () => {
  it('is unarmed, never acts, and takes no turn', () => {
    const p = rider();
    const b = battle([fighter('a'), p, foe({ weapons: [] })]);
    expect(whyNot(b, { kind: 'cover', actor: 'p' })).toBe('passengers keep their heads down');
    playSide(b, createRng('side'));
    expect([p.mainUsed, p.moveUsed, p.cover]).toEqual([false, false, false]);
    expect(actorsOf(b).map((a) => a.id)).toEqual(['a']);
    expect(chipOf(b, p, [])).toMatchObject({ art: 'person', tags: ['passenger'] });
    expect(living(p)).toBe(true);
  });

  it('is spared while anyone who fights can be hit', () => {
    const a = fighter('a', { hp: 10 });
    const b = battle([rider(), a, foe()]);
    const shooter = nth(b.combatants, 2);
    expect(foesOf(b, shooter).map((c) => c.id)).toEqual(['a', 'p']);
    expect(bestAttack(b, shooter)).toMatchObject({ target: 'a' });
    const gun = car({ id: 'ride', side: 'enemy', weapons: [weapon({ mounted: true })] });
    expect(bestMount(b, shooter, gun)).toMatchObject({ target: 'a' });
    Object.assign(shooter, { weapons: [knife()], band: 'melee' });
    expect(bestPrey(b, shooter)?.id).toBe('a');
    Object.assign(shooter, { weapons: [weapon()], band: 'close' });
    a.aboard = 'rig';
    expect(bestAttack(b, shooter)).toMatchObject({ target: 'p' });
    a.aboard = null;
    a.status = 'mortal';
    expect(bestMount(b, shooter, gun)).toMatchObject({ target: 'p' });
    Object.assign(shooter, { weapons: [knife()], band: 'melee' });
    expect(bestPrey(b, shooter)?.id).toBe('p');
  });

  it('falls mortally wounded, having a name (CWN 2.5.1.1)', () => {
    const p = rider();
    const b = battle([fighter('a'), p, foe()]);
    hurt(b, scriptedRng([]), p, 3, false);
    expect(p.status).toBe('mortal');
    expect(b.log).toEqual(['Pat is mortally wounded.']);
  });

  it('can be stabilized in the fight with first aid (CWN 2.5.1)', () => {
    const p = rider({ status: 'mortal', hp: 0 });
    const b = battle([fighter('a', { skills: { heal: 1 } }), p, foe()]);
    const aid = { kind: 'first-aid', actor: 'a', target: 'p' } as const;
    expect(whyNot(b, aid)).toBeNull();
    act(b, scriptedRng([6, 6]), aid);
    expect(p.status).toBe('stable');
    expect(b.log).toContain('a stabilizes Pat.');
  });

  it('is only knocked out by a non-lethal blow (CWN 2.5.6)', () => {
    const p = rider();
    const b = battle([fighter('a'), p, foe()]);
    hurt(b, scriptedRng([]), p, 3, true);
    expect([p.status, p.hp]).toEqual(['down', 0]);
    expect(b.log).toEqual(['Pat is knocked out.']);
  });

  it('saves against a Disrupt as any creature does (CWN 6.1.3.5)', () => {
    const fist = knife({ id: 'unarmed-attack', hit: 0, shock: null, trauma: null });
    const punch = (save: number) => {
      const p = rider({ band: 'melee', hp: 40, maxHp: 40 });
      const m = caster(['disrupt'], { side: 'enemy', band: 'melee', weapons: [fist] });
      (m.mage as MageKit).disrupt = 2;
      const b = battle([fighter('a'), p, m]);
      attack(b, scriptedThen([20, 1, save, 8, 8], createRng('punch')), m, fist, p);
      return { log: b.log, hp: p.hp };
    };
    const saved = punch(20);
    const failed = punch(1);
    expect(saved.log).toContain('Pat shrugs off the Disrupt.');
    expect(failed.log).toContain('The Disrupt tears into Pat for 16 more.');
    expect(saved.hp - failed.hp).toBe(16);
  });

  it('doesn’t keep the crew in the fight', () => {
    const b = battle([fighter('a', { status: 'mortal' }), rider(), foe()]);
    checkWinner(b);
    expect(b.winner).toBe('enemy');
  });

  it('never takes the wheel', () => {
    const p = rider({ aboard: 'rig' });
    const b = battle([car(), p, fighter('a', { aboard: 'rig', status: 'down' }), foe()]);
    beginTurn(b, 'party');
    expect(p.driving).toBe(false);
    nth(b.combatants, 2).status = 'up';
    beginTurn(b, 'party');
    expect(nth(b.combatants, 2).driving).toBe(true);
  });

  it('shares a wreck with the crew aboard (CWN 2.4.8.1)', () => {
    const p = rider({ aboard: 'rig', hp: 5, maxHp: 5 });
    const rig = car();
    const b = battle([rig, p, fighter('a', { aboard: 'rig', driving: true, hp: 40 }), foe()]);
    hurt(b, createRng('wreck'), rig, 20, false);
    expect(p).toMatchObject({ aboard: null, status: 'mortal' });
  });

  it('lives through an auto-resolved win the foes never turn on them in', () => {
    const p = rider();
    const b = battle([fighter('a', { hp: 90, maxHp: 90 }), p, foe({ hp: 3 })]);
    autoResolve(b, createRng('auto'));
    expect([b.winner, p.hp, p.status]).toEqual(['party', 1, 'up']);
  });
});
