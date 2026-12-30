import { describe, expect, it } from 'vitest';
import { act, whyNot } from '../../../../src/game/cwn/combat/actions.ts';
import {
  advance,
  autoResolve,
  autoRound,
  autoTurn,
  playSide,
  settle,
} from '../../../../src/game/cwn/combat/ai.ts';
import {
  answerRoadExit,
  moveVehicle,
  roadExit,
  wantedGap,
} from '../../../../src/game/cwn/combat/driving.ts';
import { beginTurn, checkWinner } from '../../../../src/game/cwn/combat/round.ts';
import type { Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { board, vehicleCombatant } from '../../../../src/game/cwn/combat/vehicles.ts';
import { vehicleStats } from '../../../../src/game/cwn/vehicles.ts';
import { step } from '../../../../src/rules/cwn/bands.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { cwn, rules } from '../fixture.ts';
import { battle, fighter, foe, weapon } from './helpers.ts';

// Driving for range (Sam's calls, 2026-11-29): an opposed Dex/Drive stunt (2.4.8.4) moves a
// vehicle a band; close, far, and extreme; pulling back from extreme gets away.
const car = (id: string, side: Combatant['side'], patch: Partial<Combatant> = {}) => {
  const stats = vehicleStats(cwn, rules.vehicles, { model: 'car', fittings: [], weapons: [] });
  return { ...vehicleCombatant(cwn, stats, [], stats.hp, id, id, side), ...patch };
};

const road = (mine: Combatant['band'] = 'far', theirs: Combatant['band'] = 'far') => {
  const v = car('v', 'party', { band: mine });
  const d = fighter('d', { skills: { drive: 2 } });
  const g = fighter('g');
  board(v, [d, g]);
  const t = car('t', 'enemy', { band: theirs });
  const e = foe('e');
  board(t, [e]);
  const walker = foe('w', { band: 'far' });
  return { v, d, g, t, e, walker, b: battle([v, d, g, t, e, walker]) };
};
const drive = (actor: string, target: string, toward: boolean) =>
  ({ kind: 'drive', actor, target, toward }) as const;

describe('bands for vehicles', () => {
  it('steps on foot no farther than far, and vehicles out to extreme but never into melee', () => {
    expect(step('far', false)).toBe('far');
    expect(step('far', false, 'close', 'extreme')).toBe('extreme');
    expect(step('close', true, 'close', 'extreme')).toBe('close');
  });
});

describe('closing in and pulling back', () => {
  it('closes in on a beaten driver, both vehicles coming to the nearer band', () => {
    const { b, v, d, g, t, e } = road('close', 'far');
    act(b, scriptedRng([1, 1, 6, 6]), drive('d', 't', true));
    expect([v.band, d.band, g.band, t.band, e.band]).toEqual(Array(5).fill('close'));
    expect(b.log.at(-1)).toBe('d closes in on t: close range.');
    expect(d.stunt).toBe(true);
  });

  it('pulls up on someone on foot, who can’t outdrive them', () => {
    const { b, walker, v } = road('far');
    act(b, scriptedRng([1, 1]), drive('d', 'w', true));
    expect([v.band, walker.band]).toEqual(['close', 'close']);
  });

  it('pulls back a band, with everyone aboard', () => {
    const { b, v, g } = road('close', 'close');
    act(b, scriptedRng([1, 1, 6, 6]), drive('d', 't', false));
    expect([v.band, g.band]).toEqual(['far', 'far']);
    expect(b.log.at(-1)).toBe('d pulls v back from t: far range.');
  });

  it('gets nowhere on a loss', () => {
    const { b, v } = road('close', 'close');
    act(b, scriptedRng([6, 6, 1, 1]), drive('d', 't', false));
    expect(b.log.at(-1)).toBe('d can’t shake t.');
    const two = road();
    act(two.b, scriptedRng([6, 6, 1, 1]), drive('d', 't', true));
    expect(two.b.log.at(-1)).toBe('d can’t catch t.');
    expect(v.band).toBe('close');
  });

  it('gets away from extreme: the crew’s fight is over once no one is left behind', () => {
    const { b, v, d, g } = road('extreme', 'far');
    act(b, scriptedRng([1, 1, 6, 6]), drive('d', 't', false));
    expect([v.status, d.status, g.status]).toEqual(['fled', 'fled', 'fled']);
    expect(b.escaped).toBe(true);
    checkWinner(b);
    expect(b.winner).toBe('enemy');
    expect(b.log.at(-1)).toBe('The crew gets away.');
  });

  it('lets foes get away too', () => {
    const { b, t, e } = road('far', 'extreme');
    b.turn = 'enemy';
    act(b, scriptedRng([1, 1, 6, 6]), drive('e', 'v', false));
    expect([t.status, e.status, b.escaped]).toEqual(['fled', 'fled', undefined]);
  });

  it('is the driver’s one stunt a turn, ramming only from close range', () => {
    const { b, v, g } = road('far', 'close');
    expect(whyNot(b, drive('g', 't', true))).toBe('only the driver can do that');
    expect(whyNot(b, { kind: 'ram', actor: 'd', target: 't' })).toBe('ram from close range');
    moveVehicle(b, v, 'close');
    expect(g.band).toBe('close');
    expect(whyNot(b, drive('d', 't', true))).toBe('already at close range');
    expect(whyNot(b, drive('d', 't', false))).toBeNull();
    v.spell.stalledUntil = b.round;
    expect(whyNot(b, drive('d', 't', false))).toBe('the engine has stalled');
    v.spell.stalledUntil = null;
    act(b, scriptedRng([6, 6, 1, 1]), drive('d', 't', false));
    expect(whyNot(b, { kind: 'ram', actor: 'd', target: 't' })).toBe(
      'already pulled a stunt this turn',
    );
  });

  it('lets those who climb out at extreme stand at far', () => {
    const { b, g } = road('extreme');
    act(b, scriptedRng([]), { kind: 'bail-out', actor: 'g' });
    expect(g.band).toBe('far');
  });
});

describe('where a driver wants to be', () => {
  it('goes close to ram, else where its guns do best, staying put on a tie', () => {
    const { b, v, g } = road();
    expect(wantedGap(b, v, 'far', true)).toBe('close');
    // A heavy pistol: in range close, -2 at far, out of reach at extreme.
    expect(wantedGap(b, v, 'far', false)).toBe('close');
    g.weapons = [weapon({ range: { normal: 300, max: 600 } }), weapon({ melee: true })];
    expect(wantedGap(b, v, 'extreme', false)).toBe('extreme');
    g.weapons = [weapon({ range: null })];
    expect(wantedGap(b, v, 'far', false)).toBe('far');
  });

  it('rams a lighter vehicle from close range, closing in first', () => {
    const { b, d } = road('close', 'close');
    autoTurn(b, scriptedRng([1, 1, 6, 6]), d);
    expect(b.log.at(-1)).toBe('d rams t!');
    const far = road();
    autoTurn(far.b, scriptedRng([1, 1, 6, 6]), far.d);
    expect(far.b.log.at(-1)).toBe('d closes in on t: close range.');
  });

  it('keeps its range when it likes it, and has nothing to chase with no foe left', () => {
    const { b, d, t, g } = road('far', 'far');
    t.maxHp = 999;
    g.weapons = [weapon({ range: { normal: 50, max: 100 } })];
    autoTurn(b, scriptedRng([]), d);
    expect(d.stunt).toBe(false);
    const empty = road();
    for (const c of [empty.t, empty.e, empty.walker]) c.status = 'dead';
    autoTurn(empty.b, scriptedRng([]), empty.d);
    expect(empty.d.stunt).toBe(false);
  });

  it('chases foes on foot once the vehicles are gone', () => {
    const { b, d, t } = road('far');
    t.status = 'destroyed';
    answerRoadExit(b, false);
    autoTurn(b, scriptedRng([1, 1, 6, 6, 20]), d);
    expect(b.log).toContain('d drives to close range from w.');
    expect(d.stunt).toBe(true);
  });

  it('holds its range when the only foe is out of reach of a ram and the guns reach it', () => {
    const { b, d, g, t, e, walker } = road('far');
    t.status = 'destroyed';
    e.status = 'fled';
    walker.droneMove = { mode: 'fly', meters: 20 };
    g.weapons = [weapon({ range: { normal: 300, max: 600 } })];
    answerRoadExit(b, false);
    autoTurn(b, scriptedRng([]), d);
    expect([d.band, d.stunt, b.log]).toEqual(['far', false, []]);
  });
});

describe('after the enemy vehicles are gone', () => {
  const againstFoot = () => {
    const r = road('extreme', 'far');
    r.t.status = 'destroyed';
    r.e.aboard = null;
    r.e.status = 'fled';
    return r;
  };

  it('pauses manual orders, turn advancement, and auto-resolve for the decision', () => {
    const { b, v, d } = againstFoot();
    const rng = scriptedRng([]);
    expect(roadExit(b)).toBe(v);
    expect(act(b, rng, { kind: 'bail-out', actor: d.id })).toBe(
      'choose whether to drive away or fight on',
    );
    playSide(b, rng);
    advance(b, rng);
    autoResolve(b, rng);
    expect(autoRound(b, rng)).toBe(false);
    expect([b.round, b.turn, b.winner]).toEqual([1, 'party', null]);
    answerRoadExit(b, false);
    answerRoadExit(b, true);
    expect(roadExit(b)).toBeUndefined();
    expect(v.status).toBe('up');
  });

  it.each(['held', 'drones', 'spirits'] as const)(
    'pauses between %s attacks when the first wrecks the last vehicle',
    (stage) => {
      const { b, v, d, t, e, walker } = road('close', 'close');
      t.hp = 1;
      t.armor = 0;
      e.weapons = walker.weapons = [];
      const attacker = (id: string, target: string) =>
        fighter(id, {
          kind: stage === 'spirits' ? 'spirit' : 'drone',
          autonomous: stage === 'drones',
          hijackedBy: stage === 'held' ? d.id : null,
          order: target,
          pilot: d.id,
          weapons: [weapon({ hit: 30, trauma: null })],
          spirit:
            stage === 'spirits'
              ? {
                  summoner: d.id,
                  ritual: true,
                  hitDice: 1,
                  form: 'physical',
                  powers: [],
                  level: 1,
                  readyRound: 1,
                  uses: {},
                  misleadRound: null,
                  aura: null,
                }
              : null,
        });
      const first = attacker('first', t.id);
      const second = attacker('second', walker.id);
      b.combatants.push(first, second);
      advance(b, scriptedRng([10, 2, 20, 20, 20]));
      expect(roadExit(b)).toBe(v);
      expect(b.endPhase).toMatchObject({ stage });
      expect([b.turn, b.round, e.moveUsed]).toEqual(['party', 1, false]);
      expect([first.weapons[0]?.loaded, second.weapons[0]?.loaded]).toEqual([7, 8]);

      answerRoadExit(b, false);
      advance(b, scriptedRng([10, 2]));
      expect([b.endPhase, b.turn, b.round]).toEqual([undefined, 'party', 2]);
      expect([first.weapons[0]?.loaded, second.weapons[0]?.loaded]).toEqual([7, 7]);
    },
  );

  it('lets the rig pick any range without a roll, and ram in the same turn', () => {
    const { b, v, d, g, walker } = againstFoot();
    const close = { kind: 'set-range', actor: d.id, target: walker.id, band: 'close' } as const;
    answerRoadExit(b, false);
    expect(act(b, scriptedRng([]), close)).toBeNull();
    expect([v.band, d.band, g.band, walker.band]).toEqual(Array(4).fill('close'));
    expect(whyNot(b, { ...close, band: 'far' })).toBe('already changed range this turn');
    expect(
      act(b, scriptedRng([1, 1, 6, 6, 20]), { kind: 'ram', actor: d.id, target: walker.id }),
    ).toBeNull();
    expect(d.stunt).toBe(true);
    beginTurn(b, 'party');
    expect(whyNot(b, close)).toBe('already at that range');
    expect(act(b, scriptedRng([]), { ...close, band: 'extreme' })).toBeNull();
    expect(v.band).toBe('extreme');
  });

  it('reserves direct range changes for unopposed drivers and lets them escape from extreme', () => {
    const opposed = road('far');
    const far = { kind: 'set-range', actor: 'd', target: 'w', band: 'extreme' } as const;
    expect(whyNot(opposed.b, far)).toBe('an enemy vehicle can contest the maneuver');
    const { b, v } = againstFoot();
    answerRoadExit(b, false);
    expect(whyNot(b, drive('d', 'w', true))).toBe('choose a range directly');
    expect(act(b, scriptedRng([]), drive('d', 'w', false))).toBeNull();
    expect(v.status).toBe('fled');
  });

  it('waits until the crew has a way to drive away', () => {
    const { b, v, d, g, walker } = againstFoot();
    v.spell.stalledUntil = b.round;
    expect(roadExit(b)).toBeUndefined();
    v.spell.stalledUntil = null;
    d.aboard = g.aboard = null;
    expect(roadExit(b)).toBeUndefined();
    d.aboard = v.id;
    walker.status = 'dead';
    expect(roadExit(b)).toBeUndefined();
  });

  it('can instead leave immediately with those aboard, while foot crew keep fighting', () => {
    const { b, v, d, g, walker } = againstFoot();
    const onFoot = fighter('foot');
    b.combatants.push(onFoot);
    answerRoadExit(b, true);
    settle(b, scriptedRng([]));
    expect([v.status, d.status, g.status, onFoot.status, walker.status]).toEqual([
      'fled',
      'fled',
      'fled',
      'up',
      'up',
    ]);
    // With one of the crew still fighting on foot, the fight isn't escaped: it's won or lost.
    expect(b.escaped).toBe(false);
    expect(b.winner).toBeNull();
    onFoot.status = 'down';
    checkWinner(b);
    expect(b.winner).toBe('enemy');
    expect(b.log.at(-1)).toBe('The party falls.');
  });
});
