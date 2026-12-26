import { describe, expect, it } from 'vitest';
import type { Npc } from '../../../../src/data/schemas/cwn/index.ts';
import {
  advance,
  autoResolve,
  bestAttack,
  finishTurn,
} from '../../../../src/game/cwn/combat/ai.ts';
import { answerRoadExit, roadExit } from '../../../../src/game/cwn/combat/driving.ts';
import { npcCombatant } from '../../../../src/game/cwn/combat/foes.ts';
import { checkMorale } from '../../../../src/game/cwn/combat/morale.ts';
import { checkWinner, startBattle } from '../../../../src/game/cwn/combat/round.ts';
import type { Battle, Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { chipOf } from '../../../../src/render/cwn-field.ts';
import { actorsOf, whoActs } from '../../../../src/render/cwn-turn.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { cwn } from '../fixture.ts';
import { THUG } from '../wastes/passenger-helpers.ts';
import { battle, fighter, foe, knife, nth, weapon } from './helpers.ts';

const guard = (id: string, patch: Partial<Combatant> = {}) => foe(id, { side: 'party', ...patch });
const idle = (id: string, patch: Partial<Combatant> = {}) => foe(id, { weapons: [], ...patch });
const status = (b: Battle) => b.combatants.map((c) => c.status);

describe('an NPC hired to fight for the crew', () => {
  it('acts once, by itself, in the crew’s turn', () => {
    const g = guard('g');
    const b = battle([fighter('a', { weapons: [] }), g, idle('t', { hp: 50 })]);
    expect(actorsOf(b).map((x) => x.id)).toEqual(['a']);
    expect(whoActs(b, 'g')).toBe('a');
    expect(chipOf(b, g, []).tags).toContain('hired');
    advance(b, scriptedRng([2]));
    expect(b.events).toEqual([{ kind: 'miss', actor: 'g', target: 't', amount: 0 }]);
    expect([nth(g.weapons, 0).loaded, b.round]).toEqual([7, 2]);
    autoResolve(b, scriptedRng([2]), 2);
    expect([nth(g.weapons, 0).loaded, b.round]).toEqual([6, 3]);
  });

  it('closes with a blade as the foes do', () => {
    const g = guard('g', { weapons: [knife()], band: 'melee' });
    const t = idle('t', { hp: 50 });
    const b = battle([fighter('a', { weapons: [] }), g, t]);
    finishTurn(b, scriptedRng([2, 2]));
    expect(t.band).toBe('melee');
    expect(b.log).toContain('g closes with t.');
  });

  it('is fair game for the foes, as any fighter is', () => {
    const t = foe('t');
    const b = battle([fighter('a', { hp: 40 }), guard('g', { hp: 1 }), t]);
    expect(bestAttack(b, t)).toMatchObject({ target: 'g' });
  });

  it('leaves the rest of the turn alone once it wins the fight', () => {
    const second = guard('h');
    const b = battle([fighter('a'), guard('g', { weapons: [weapon({ hit: 30 })] }), second]);
    b.combatants.push(idle('t', { hp: 1 }));
    advance(b, scriptedRng([10, 8, 1, 1, 1]));
    expect([b.winner, nth(second.weapons, 0).loaded]).toEqual(['party', 8]);
  });

  it('waits while the crew decides whether to drive off, then the next one acts', () => {
    const rig = fighter('rig', { kind: 'vehicle' });
    const a = fighter('a', { aboard: 'rig', driving: true });
    const shots = { weapons: [weapon({ hit: 30, vsMachines: true })], aboard: 'rig' };
    const ride = foe('ride', { kind: 'vehicle', morale: null, hp: 1 });
    const t = idle('t', { hp: 50, band: 'far' });
    const b = battle([rig, a, guard('g', shots), guard('h', { aboard: 'rig' }), ride, t]);
    advance(b, scriptedRng([10, 8, 1]));
    expect(roadExit(b)).toBe(rig);
    expect(b.endPhase).toEqual({ stage: 'hired', next: 3 });
    answerRoadExit(b, false);
    advance(b, scriptedRng([2]));
    expect([b.endPhase, b.round]).toEqual([undefined, 2]);
  });

  it('fights an SRD stat block’s fight for the crew', () => {
    const thug = cwn.npcs.find((n) => n.id === THUG) as Npc;
    const mine = { ...npcCombatant(cwn, thug, 0, 'close'), id: 'g', side: 'party' as const };
    const b = startBattle(createRng('thug'), [mine, npcCombatant(cwn, thug, 1, 'close')]);
    autoResolve(b, createRng('thugs'));
    expect(b.winner).not.toBeNull();
  });
});

describe('a hired NPC’s Morale (CWN 5.2.1)', () => {
  it('is checked by its own score on the crew’s first death and at half down', () => {
    const [a, c, d] = [fighter('a'), fighter('c'), fighter('d')];
    const [g, h] = [guard('g', { morale: 7 }), guard('h', { morale: 11 })];
    const b = battle([a, c, d, g, h, foe('t')]);
    checkMorale(b, scriptedRng([]));
    a.status = 'mortal';
    checkMorale(b, scriptedRng([]));
    a.status = 'dead';
    checkMorale(b, scriptedRng([3, 4]));
    expect([g.status, h.status]).toEqual(['fled', 'up']);
    expect(b.log).toEqual(['The hired guards check their morale (7).', 'g breaks and runs.']);
    // Two of five are lost; a third, and more than half are.
    c.status = 'mortal';
    checkMorale(b, scriptedRng([2, 2]));
    checkMorale(b, scriptedRng([]));
    expect([h.status, d.status]).toEqual(['up', 'up']);
  });

  it('counts operators and the hired, and no one else', () => {
    const others = (['passenger', 'drone', 'vehicle', 'spirit', 'machine'] as const).map((kind) =>
      fighter(kind, { kind, status: 'dead', morale: kind === 'machine' ? 6 : null }),
    );
    const b = battle([fighter('a'), guard('g'), ...others, foe('t')]);
    checkMorale(b, scriptedRng([]));
    nth(b.combatants, 0).status = 'down';
    checkMorale(b, scriptedRng([]));
    b.combatants.push(guard('h', { status: 'dead' }));
    checkMorale(b, scriptedRng([6, 6]));
    expect(nth(b.combatants, 1).status).toBe('fled');
  });

  it('rolls nothing with none of them up, or for one with no score', () => {
    const b = battle([fighter('a', { status: 'dead' }), fighter('c'), foe('t')]);
    checkMorale(b, scriptedRng([]));
    b.combatants.push(guard('g', { status: 'dead' }), guard('loyal', { morale: null }));
    checkMorale(b, scriptedRng([]));
    expect([b.hiredMorale, b.log]).toEqual([undefined, []]);
  });
});

describe('who keeps the crew’s side in the fight', () => {
  it('is its operators, if it began with any', () => {
    const b = battle([fighter('a', { status: 'mortal' }), guard('g'), foe('t')]);
    checkWinner(b);
    expect(b.winner).toBe('enemy');
  });

  it('is the hired when it began with none, but never a passenger', () => {
    const rider = fighter('p', { kind: 'passenger' });
    const b = battle([rider, guard('g'), guard('h', { status: 'fled' }), foe('t')]);
    checkWinner(b);
    expect(b.winner).toBeNull();
    nth(b.combatants, 1).status = 'dead';
    checkWinner(b);
    expect([b.winner, status(b)[0]]).toEqual(['enemy', 'up']);
  });
});
