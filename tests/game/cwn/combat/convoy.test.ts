import { describe, expect, it } from 'vitest';
import { autoTurn } from '../../../../src/game/cwn/combat/ai.ts';
import { hurt } from '../../../../src/game/cwn/combat/attack.ts';
import { answerRoadExit, escape, roadExit } from '../../../../src/game/cwn/combat/driving.ts';
import { gotAway } from '../../../../src/game/cwn/combat/harm.ts';
import type { Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { board, vehicleCombatant } from '../../../../src/game/cwn/combat/vehicles.ts';
import { vehicleStats } from '../../../../src/game/cwn/vehicles.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { cwn, rules } from '../fixture.ts';
import { battle, fighter, foe } from './helpers.ts';

// Kept vehicles (Sam's calls, docs/rules-adaptation.md): the crew may field more than one vehicle.
const vehicle = (model: string, id: string, side: Combatant['side'], band: Combatant['band']) => {
  const stats = vehicleStats(cwn, rules.vehicles, { model, fittings: [], weapons: [] });
  return { ...vehicleCombatant(cwn, stats, [], stats.hp, id, id, side), band };
};

/** The rig and a car for the crew, a driver in each; a foe car and a foe on foot. */
const convoy = () => {
  const rig = vehicle('truck', 'rig', 'party', 'far');
  const car = vehicle('car', 'car', 'party', 'far');
  const a = fighter('a', { skills: { drive: 1 } });
  const c = fighter('c', { skills: { drive: 1 } });
  board(rig, [a]);
  board(car, [c]);
  const t = vehicle('car', 't', 'enemy', 'far');
  const e = foe('e');
  board(t, [e]);
  const walker = foe('w', { band: 'far' });
  return { rig, car, a, c, t, e, walker, b: battle([rig, car, a, c, t, e, walker]) };
};

describe('a convoy getting away', () => {
  it('has escaped only once every one of its vehicles is gone', () => {
    const { b, rig, car, c } = convoy();
    escape(b, car);
    expect([car.status, c.status, b.escaped, gotAway(b)]).toEqual(['fled', 'fled', false, true]);
    escape(b, rig);
    expect(b.escaped).toBe(true);
  });

  it('drives every vehicle away from foes on foot, or none', () => {
    const left = convoy();
    left.t.status = 'destroyed';
    left.e.aboard = null;
    expect(roadExit(left.b)).toBe(left.rig);
    answerRoadExit(left.b, true);
    expect([left.rig.status, left.car.status, left.b.escaped]).toEqual(['fled', 'fled', true]);
    const stay = convoy();
    stay.t.status = 'destroyed';
    stay.e.aboard = null;
    answerRoadExit(stay.b, false);
    expect([stay.rig.status, stay.car.status, stay.b.escaped]).toEqual(['up', 'up', undefined]);
  });

  it('leaves its crew at a wreck to fight on, though another vehicle still runs', () => {
    const { b, car, c } = convoy();
    car.hp = 1;
    c.hp = c.maxHp = 40;
    hurt(b, scriptedRng([20, 20, 20]), car, 2, false);
    expect([c.status, c.aboard]).toEqual(['up', null]);
    expect(b.log.at(-1)).toBe('c crawls out of the wreck.');
    expect(gotAway(b)).toBe(false);
  });
});

describe('a foe driver ramming a convoy', () => {
  it('goes for the heaviest vehicle it can ram', () => {
    const { b, rig, car, t, e } = convoy();
    for (const v of [rig, car, t]) v.band = 'close';
    t.maxHp = car.maxHp;
    b.turn = 'enemy';
    rig.maxHp = car.maxHp - 1;
    autoTurn(b, scriptedRng([1, 1, 1, 1, 20, 20, 20, 20, 20, 20]), e);
    expect(b.log.join(' ')).toMatch(/ram car/);
  });
});
