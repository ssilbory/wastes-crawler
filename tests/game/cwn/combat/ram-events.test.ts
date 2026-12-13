import { describe, expect, it } from 'vitest';
import { board, ram, vehicleCombatant } from '../../../../src/game/cwn/combat/vehicles.ts';
import type { Combatant } from '../../../../src/game/cwn/combat/types.ts';
import { vehicleStats } from '../../../../src/game/cwn/vehicles.ts';
import { scriptedRng } from '../../../helpers/scripted-rng.ts';
import { cwn, rules } from '../fixture.ts';
import { battle, fighter, foe } from './helpers.ts';

const car = (id: string, side: Combatant['side'] = 'party', patch: Partial<Combatant> = {}) => {
  const stats = vehicleStats(cwn, rules.vehicles, {
    model: 'car',
    fittings: [],
    weapons: ['rifle'],
  });
  return { ...vehicleCombatant(cwn, stats, ['rifle'], stats.hp, id, id, side), ...patch };
};

describe('ramming keeps its blows for the floating numbers (CWN 2.4.8.4)', () => {
  it('keeps a failed ram as a miss, and a ram as a hit on each vehicle', () => {
    const v = car('v');
    const t = car('t', 'enemy');
    const a = fighter('a', { skills: { drive: 1 } });
    const d = foe('d');
    board(v, [a]);
    board(t, [d]);
    const b = battle([v, a, t, d]);
    ram(b, scriptedRng([6, 6, 1, 1]), a, t);
    ram(b, scriptedRng([1, 1, 6, 6]), a, t);
    expect(b.events).toEqual([
      { kind: 'miss', actor: 'a', target: 't', amount: 0 },
      { kind: 'hit', actor: 'a', target: 't', amount: 24 },
      { kind: 'hit', actor: 't', target: 'v', amount: 24 },
    ]);
  });

  it('keeps a ram its Armor stops whole as turned, on either vehicle', () => {
    const v = car('v', 'party', { armor: 30 });
    const t = car('t', 'enemy', { armor: 30 });
    const a = fighter('a');
    board(v, [a]);
    const b = battle([v, a, t]);
    ram(b, scriptedRng([1, 1]), a, t);
    expect([t.hp, v.hp]).toEqual([30, 30]);
    expect(b.events).toEqual([
      { kind: 'turned', actor: 'a', target: 't', amount: 0 },
      { kind: 'turned', actor: 't', target: 'v', amount: 0 },
    ]);
  });

  it('keeps running someone over as a miss, a hit past Soak, or turned by Soak', () => {
    const v = car('v');
    const d = fighter('d', { skills: { drive: 1 } });
    const t = foe('t', { hp: 110, maxHp: 110, soak: 3, evasionSave: 10 });
    board(v, [d]);
    const b = battle([v, d, t]);
    ram(b, scriptedRng([6, 6, 1, 1]), d, t);
    ram(b, scriptedRng([1, 1, 6, 6, 1, 12]), d, t);
    t.soak = 100;
    ram(b, scriptedRng([1, 1, 6, 6, 1, 1]), d, t);
    expect(t.hp).toBe(23);
    expect(b.events).toEqual([
      { kind: 'miss', actor: 'd', target: 't', amount: 0 },
      { kind: 'hit', actor: 'd', target: 't', amount: 87 },
      { kind: 'turned', actor: 'd', target: 't', amount: 0 },
    ]);
  });
});
