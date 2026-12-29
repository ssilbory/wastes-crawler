import { describe, expect, it } from 'vitest';
import { freshSpellState } from '../../src/game/cwn/combat/setup.ts';
import type { Combatant } from '../../src/game/cwn/combat/types.ts';
import { actorsOf, canStillAct, nextActor, turnEnd, whoActs } from '../../src/render/cwn-turn.ts';
import { battle, fighter, foe, knife, weapon } from '../game/cwn/combat/helpers.ts';

// Whose go it is, and when the crew's turn is over (Sam's ask, 2026-12-25).
const SPENT = { mainUsed: true, moveUsed: true };
const spent = (id: string, patch: Partial<Combatant> = {}) => fighter(id, { ...SPENT, ...patch });
const rig = (patch: Partial<Combatant> = {}) =>
  fighter('rig', { kind: 'vehicle', weapons: [], ...patch });
const bike = (patch: Partial<Combatant> = {}) => foe('bike', { kind: 'vehicle', ...patch });
/** At the wheel: the Main action has gone to it (2.4.8). */
const driver = (patch: Partial<Combatant> = {}) =>
  fighter('d', { mainUsed: true, aboard: 'rig', driving: true, ...patch });

describe('who acts', () => {
  const jinx = () => fighter('jinx', { name: 'Jinx' });
  const down = () => fighter('down', { status: 'down' });

  it('lists the crew still up, with what they have left', () => {
    const b = battle([fighter('rook', { mainUsed: true }), down(), foe('f')]);
    expect(actorsOf(b)).toEqual([
      { id: 'rook', name: 'rook', main: false, move: true, ready: false },
    ]);
  });

  it('keeps the one picked, else the first who isn’t finished', () => {
    const b = battle([fighter('rook', { mainUsed: true }), jinx()]);
    expect(whoActs(b, 'rook')).toBe('rook');
    expect(whoActs(b, null)).toBe('jinx');
    expect(whoActs(b, 'gone')).toBe('jinx');
    expect(whoActs(b, null, ['jinx'])).toBe('rook');
    expect(whoActs(b, 'jinx', ['jinx'])).toBe('jinx');
    expect(whoActs(battle([fighter('rook', { mainUsed: true })]), null)).toBe('rook');
    expect(whoActs(battle([foe('f')]), null)).toBeNull();
  });

  it('stays while a Main action is left, then moves to the next with one, round the crew', () => {
    const b = battle([
      fighter('a'),
      fighter('b', { mainUsed: true }),
      fighter('c', { mainUsed: true }),
    ]);
    expect(nextActor(b, 'b')).toBe('a');
    expect(nextActor(b, 'a')).toBe('a');
    expect(nextActor(b, 'gone')).toBe('a');
    const two = battle([fighter('a', { moveUsed: true }), fighter('b')]);
    expect(nextActor(two, 'a')).toBe('a');
    expect(nextActor(two, 'a', ['a'])).toBe('b');
    expect(nextActor(two, 'b', ['a', 'b'])).toBe('b');
  });

  it('counts a driver with a stunt to pull, though the wheel took their Main (2.4.8)', () => {
    const road = (patch: Partial<Combatant> = {}) =>
      battle([fighter('a', { mainUsed: true }), rig(), driver(patch), bike()]);
    expect(whoActs(road(), null)).toBe('d');
    expect(nextActor(road(), 'a')).toBe('d');
    expect(nextActor(road({ stunt: true }), 'a')).toBe('a');
    // No stunt to pull: the engine is dead, or no one is there to pull it on.
    const stalled = { ...freshSpellState(), stalledUntil: 1 };
    expect(actorsOf(battle([rig({ spell: stalled }), driver(), bike()]))[0]?.ready).toBe(false);
    expect(actorsOf(battle([rig(), driver()]))[0]?.ready).toBe(false);
  });

  it('lets a driver who has set the range go, unless there is someone to run over', () => {
    const near = (band: 'close' | 'far') =>
      actorsOf(battle([rig(), driver({ rangeSet: true }), foe('f', { band })]))[0]?.ready;
    expect(near('far')).toBe(false);
    expect(near('close')).toBe(true);
  });
});

describe('what is still open to an operator', () => {
  const open = (patch: Partial<Combatant>, others: Combatant[] = [], round = 1) => {
    const c = spent('a', patch);
    return canStillAct(battle([c, foe('f'), ...others], { round, access: { a: 9 } }), c);
  };

  it('is nothing with both actions spent', () => {
    expect(open({})).toBe(false);
  });

  it('is a Main action, a Move, or a way out of a vehicle', () => {
    expect(open({ mainUsed: false })).toBe(true);
    expect(open({ moveUsed: false })).toBe(true);
    expect(open({ moveUsed: false, aboard: 'rig' }, [rig()])).toBe(true);
    expect(open({ aboard: 'rig' }, [rig()])).toBe(false);
  });

  it('is a reload that takes no action, and not a full gun’s', () => {
    const quick = (loaded: number) => [weapon({ quickReload: true, loaded })];
    expect(open({ skills: { shoot: 1 }, weapons: quick(7) })).toBe(true);
    expect(open({ skills: { shoot: 1 }, weapons: quick(8) })).toBe(false);
    expect(open({ skills: { shoot: 0 }, weapons: quick(7) })).toBe(false);
  });

  it('is Haste’s extra action, once a round', () => {
    const haste = (usedRound: number | null) => ({
      spell: { ...freshSpellState(), haste: { until: 3, usedRound } },
    });
    expect(open(haste(null))).toBe(true);
    expect(open(haste(1))).toBe(false);
  });

  it('is a mark or a shield on foot, for one held fast by a snare', () => {
    const snared = { ...freshSpellState(), snared: true };
    const left = (patch: Partial<Combatant>, others: Combatant[]) => {
      const c = fighter('a', { mainUsed: true, spell: snared, ...patch });
      return canStillAct(battle([c, ...others], { ground: { place: 'street', spots: [] } }), c);
    };
    expect(left({}, [foe('f')])).toBe(true);
    expect(left({}, [foe('f', { markedBy: 'z' })])).toBe(false);
    expect(left({ skills: { stab: 1 } }, [fighter('z')])).toBe(true);
    expect(left({ moveUsed: true }, [foe('f')])).toBe(false);
  });

  it('is reflexes, or a blade to conjure', () => {
    const reflexes = { uses: 1, move: false, usedRound: null, action: false };
    expect(open({ reflexes })).toBe(true);
    expect(open({ reflexes: { ...reflexes, uses: 0 } })).toBe(false);
    const graced = (conjuredRound: number | null) =>
      ({ blades: [knife()], conjuredRound }) as unknown as Combatant['graced'];
    expect(open({ graced: graced(null) })).toBe(true);
    expect(open({ graced: graced(1) })).toBe(false);
  });

  it('is a mod’s On Turn order', () => {
    const burst = (state: 'ready' | 'spent') =>
      knife({ shockBurst: { state, damage: { count: 2, sides: 6, modifier: 0 }, shock: 2 } });
    expect(open({ weapons: [burst('ready')] })).toBe(true);
    expect(open({ weapons: [burst('spent')] })).toBe(false);
  });

  it('is the Hacker’s free hack, at a machine in reach', () => {
    const kit = {
      cpu: 1,
      verbs: { glitch: { name: 'Glitch', access: 1, checkMod: 0 } },
      program: 1,
      int: 0,
      penalty: 0,
      hacker: true,
    };
    const roach = (patch = {}) => foe('r', { kind: 'machine', hackable: true, ...patch });
    expect(open({ kit }, [roach()])).toBe(true);
    expect(open({ kit, freeHack: true }, [roach()])).toBe(false);
    expect(open({ kit: { ...kit, hacker: false } }, [roach()])).toBe(false);
    expect(open({ kit }, [roach({ band: 'far' })])).toBe(false);
  });
});

describe('the end of the crew’s turn', () => {
  it('waits on anyone with a Main action, until they are Done', () => {
    const b = battle([spent('a'), fighter('b', { moveUsed: true }), foe('f')]);
    expect(turnEnd(b, [])).toBe('open');
    expect(turnEnd(b, ['a'])).toBe('open');
    // Done is no rule: they could still act.
    expect(turnEnd(b, ['b'])).toBe('soon');
  });

  it('comes at once with nothing left, and after a wait with a Move left', () => {
    expect(turnEnd(battle([spent('a'), spent('b'), foe('f')]), [])).toBe('now');
    const b = battle([spent('a'), spent('b', { moveUsed: false }), foe('f')]);
    expect(turnEnd(b, [])).toBe('soon');
  });

  it('isn’t held up by the fallen, passengers, hired guards, drones, or spirits', () => {
    const others = [
      fighter('down', { status: 'mortal' }),
      fighter('rider', { kind: 'passenger' }),
      foe('guard', { side: 'party' }),
      fighter('drone', { kind: 'drone', autonomous: true }),
      fighter('spirit', { kind: 'spirit' }),
    ];
    expect(turnEnd(battle([spent('a'), ...others, foe('f')]), [])).toBe('now');
    // With no operator in the fight, no one finishes it.
    expect(turnEnd(battle([...others, foe('f')]), [])).toBe('open');
  });

  it('waits on a driver’s stunt, and after it for a way out of the vehicle', () => {
    const road = (patch: Partial<Combatant>) => battle([rig(), driver(patch), bike()]);
    expect(turnEnd(road({}), [])).toBe('open');
    expect(turnEnd(road({ stunt: true }), [])).toBe('soon');
    expect(turnEnd(road({ stunt: true, moveUsed: true }), [])).toBe('now');
  });

  it('never comes on the foes’ turn, after the fight, or while the crew may drive away', () => {
    const all = [spent('a'), foe('f')];
    expect(turnEnd(battle(all, { turn: 'enemy' }), [])).toBe('open');
    expect(turnEnd(battle(all, { winner: 'party' }), [])).toBe('open');
    const wreck = bike({ status: 'destroyed' });
    const leaving = [rig(), driver({ stunt: true, moveUsed: true }), wreck, foe('f')];
    expect(turnEnd(battle(leaving), [])).toBe('open');
    // Fighting on, the driver has the range to set, stunt or no stunt.
    expect(turnEnd(battle(leaving, { roadExitAnswered: true }), [])).toBe('soon');
  });
});
