import { describe, expect, it } from 'vitest';
import { act, whyNot } from '../../../../src/game/cwn/combat/actions.ts';
import { autoTurn } from '../../../../src/game/cwn/combat/ai.ts';
import { moveVehicle, wantedGap } from '../../../../src/game/cwn/combat/driving.ts';
import { checkWinner } from '../../../../src/game/cwn/combat/round.ts';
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
    autoTurn(b, scriptedRng([1, 1]), d);
    expect(b.log.at(-1)).toBe('d closes in on w: close range.');
  });
});
