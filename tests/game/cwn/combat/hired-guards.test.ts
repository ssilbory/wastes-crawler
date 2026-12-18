import { describe, expect, it } from 'vitest';
import type { Npc } from '../../../../src/data/schemas/cwn/index.ts';
import { act, whyNot } from '../../../../src/game/cwn/combat/actions.ts';
import { advance, autoResolve, finishTurn } from '../../../../src/game/cwn/combat/ai.ts';
import { castWhyNot } from '../../../../src/game/cwn/combat/casting.ts';
import { guardCombatant } from '../../../../src/game/cwn/combat/foes.ts';
import { hurt } from '../../../../src/game/cwn/combat/harm.ts';
import { checkMorale } from '../../../../src/game/cwn/combat/morale.ts';
import { beginTurn, endTurn, startBattle } from '../../../../src/game/cwn/combat/round.ts';
import type { Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { cwn } from '../fixture.ts';
import { battle, fighter, foe, nth, weapon } from './helpers.ts';
import { caster, high } from './spell-helpers.ts';

const guard = (id: string, patch: Partial<Combatant> = {}) =>
  foe(id, { side: 'party', strain: { taken: 0, room: 10 }, ...patch });
const idle = (id: string, patch: Partial<Combatant> = {}) => foe(id, { weapons: [], ...patch });
const elite = cwn.npcs.find((n) => n.id === 'response-team-commander-or-swat-captain') as Npc;

describe('a hired guard at 0 hit points (CWN 2.5.1)', () => {
  it('is Mortally Wounded where a foe dies, and first aid reaches them', () => {
    const medic = fighter('a', { skills: { heal: 4 }, intDexModifier: 2 });
    const g = guard('g');
    const b = battle([medic, g, idle('t', { hp: 50 })]);
    hurt(b, scriptedRng([]), g, 99, false);
    expect([g.status, g.hp, b.log.at(-1)]).toEqual(['mortal', 0, 'g is mortally wounded.']);
    expect(act(b, scriptedRng([6, 6]), { kind: 'first-aid', actor: 'a', target: 'g' })).toBeNull();
    expect(g.status).toBe('stable');
  });

  it('dies after six rounds untended', () => {
    const g = guard('g', { status: 'mortal', hp: 0 });
    const b = battle([fighter('a', { weapons: [] }), g, idle('t', { hp: 50 })]);
    for (let i = 0; i < 20 && g.status === 'mortal'; i++) endTurn(b);
    expect(g.status).toBe('dead');
  });

  it('isn’t a death for Morale until they die of it', () => {
    const [g, h] = [guard('g', { status: 'mortal' }), guard('h', { morale: 7 })];
    const b = battle([fighter('a'), fighter('c'), g, h, foe('t')]);
    checkMorale(b, scriptedRng([]));
    g.status = 'dead';
    checkMorale(b, scriptedRng([6, 6]));
    expect(h.status).toBe('fled');
  });
});

describe('a hired guard aboard', () => {
  it('leaves the wheel alone when the driver falls, and no one drives', () => {
    const rig = fighter('rig', { kind: 'vehicle' });
    const a = fighter('a', { aboard: 'rig', driving: true, status: 'mortal' });
    const g = guard('g', { aboard: 'rig' });
    const b = battle([rig, a, g, foe('t')]);
    beginTurn(b, 'party');
    expect([g.driving, g.mainUsed]).toEqual([false, false]);
  });

  it('fires their own gun with no driver left, and no mounted one', () => {
    const mount = weapon({ id: 'mg', name: 'Machine Gun', mounted: true, hit: 30 });
    const rig = fighter('rig', { kind: 'vehicle', weapons: [mount], hp: 50 });
    const g = guard('g', { aboard: 'rig' });
    const b = battle([rig, g, idle('t', { hp: 50 })]);
    finishTurn(b, scriptedRng([2]));
    expect([rig.mountsFired, mount.loaded, nth(g.weapons, 0).loaded]).toEqual([[], 8, 7]);
  });

  it('reloads an empty gun aboard, as an operator can and a foe can’t', () => {
    const rig = fighter('rig', { kind: 'vehicle', hp: 50 });
    const g = guard('g', { aboard: 'rig', weapons: [weapon({ loaded: 0 })] });
    const a = fighter('a', { aboard: 'rig', weapons: [weapon({ loaded: 0 })] });
    const car = foe('car', { kind: 'vehicle', hp: 50, weapons: [] });
    const t = foe('t', { aboard: 'car', weapons: [weapon({ loaded: 0 })] });
    const b = battle([rig, a, g, car, t]);
    const reload = (actor: string) => whyNot(b, { kind: 'reload', actor, weapon: 0 });
    expect([reload('a'), reload('g')]).toEqual([null, null]);
    finishTurn(b, scriptedRng([]));
    // The player gives the operator's orders.
    expect([nth(g.weapons, 0).loaded, nth(a.weapons, 0).loaded]).toEqual([8, 0]);
    expect(b.turn).toBe('enemy');
    expect(reload('t')).toBe('not while aboard a vehicle');
  });
});

describe('spells on a hired guard', () => {
  const a = caster(['haste']);
  const cast = (target: string) => ({ kind: 'cast' as const, actor: 'm', spell: 'haste', target });

  it('reach them as they do operators, and no passenger', () => {
    const g = guard('g');
    const b = battle([a, g, fighter('p', { kind: 'passenger' }), foe('t')]);
    expect(castWhyNot(b, a, cast('g'))).toBeNull();
    expect(castWhyNot(b, a, cast('p'))).toBe('cast it on the crew');
    expect(castWhyNot(b, a, cast('t'))).toBe('cast it on the crew');
  });

  it('give a Hasted one a second attack, while there is someone to shoot', () => {
    const g = guard('g');
    g.spell.haste = { until: 9, usedRound: null };
    const b = battle([fighter('a', { weapons: [] }), g, idle('t', { hp: 50 })]);
    advance(b, scriptedRng([2, 2]));
    expect(nth(g.weapons, 0).loaded).toBe(6);
    const quiet = battle([fighter('a', { weapons: [] }), guard('h', { weapons: [] })]);
    quiet.combatants.push(idle('t', { hp: 50 }));
    expect(whyNot(quiet, { kind: 'hasten', actor: 'h' })).toBe('not Hasted');
  });
});

describe('hired guards and the waves', () => {
  const wave = (round: number, ids: string[]) => ({ round, combatants: ids.map((id) => idle(id)) });

  it('hold their place between waves, and fight the next', () => {
    const g = guard('g');
    const b = startBattle(
      createRng('w'),
      [fighter('a', { weapons: [] }), g],
      undefined,
      undefined,
      {
        waves: [
          { round: 1, combatants: [idle('x', { status: 'dead' })] },
          { round: 3, combatants: [idle('y', { hp: 50 })] },
        ],
      },
    );
    while (b.round < 3) advance(b, createRng('hold'));
    const first = nth(g.weapons, 0).loaded;
    advance(b, createRng('fight'));
    expect([b.winner, nth(g.weapons, 0).loaded]).toEqual([null, (first as number) - 1]);
  });

  it('win a fight in two waves with no operator in it', () => {
    const g = guardCombatant(cwn, elite, { id: 'g', name: 'G', hp: 20, strain: 0 }, 'close');
    const h = guardCombatant(cwn, elite, { id: 'h', name: 'H', hp: 20, strain: 0 }, 'close');
    const b = startBattle(createRng('waves'), [g, h], undefined, undefined, {
      waves: [wave(1, ['x']), wave(3, ['y'])],
    });
    autoResolve(b, createRng('waves'));
    expect(b.winner).toBe('party');
    expect(b.arrived?.map((w) => w.ids)).toEqual([['y']]);
  });

  it('check Morale apart from a runner’s side, who still gets away', () => {
    const [x, y] = [idle('x', { hp: 50 }), idle('y', { hp: 50 })];
    const g = guard('g', { morale: 12 });
    const b = startBattle(
      createRng('r'),
      [fighter('a', { weapons: [] }), guard('d', { status: 'dead' }), g, x, y],
      undefined,
      undefined,
      { runner: { id: 'y', round: 2, vehicle: 'Buggy' } },
    );
    while (b.round < 3) advance(b, createRng('run'));
    expect([y.status, b.runner?.away, g.status]).toEqual(['fled', true, 'up']);
    expect(b.log.some((l) => l.startsWith('The hired guards check their morale'))).toBe(true);
  });
});

describe('a hired guard’s Haste', () => {
  it('costs Strain by the uses they had today before the fight', () => {
    const uses = { haste: 2 };
    const g = guardCombatant(
      cwn,
      elite,
      { id: 'g', name: 'G', hp: 20, strain: 0, dayUses: uses },
      'close',
    );
    const b = battle([g, idle('x', { hp: 50 })]);
    g.spell.haste = { until: 3, usedRound: null };
    g.mainUsed = true;
    expect(act(b, high, { kind: 'hasten', actor: 'g' })).toBeNull();
    expect([g.strain, g.dayUses, uses]).toEqual([
      { taken: 2, room: 8 },
      { haste: 3 },
      { haste: 2 },
    ]);
  });

  it('starts free on a day they haven’t used it', () => {
    const g = guardCombatant(cwn, elite, { id: 'g', name: 'G', hp: 20, strain: 0 }, 'close');
    expect(g.dayUses).toEqual({});
  });
});
