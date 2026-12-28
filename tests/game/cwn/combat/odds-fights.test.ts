import { describe, expect, it } from 'vitest';
import type { Action } from '../../../../src/game/cwn/combat/actions.ts';
import { advance, toPartyTurn } from '../../../../src/game/cwn/combat/ai.ts';
import type { AttackOptions } from '../../../../src/game/cwn/combat/attack-numbers.ts';
import { attackOdds } from '../../../../src/game/cwn/combat/odds.ts';
import { gangOn } from '../../../../src/game/cwn/combat/team.ts';
import type { Battle, Combatant, CombatWeapon } from '../../../../src/game/cwn/combat/types.ts';
import { createRng, type Rng } from '../../../../src/rules/rng.ts';
import { exactAttack } from './exact.ts';
import { agree } from './odds-helpers.ts';
import { KINDS } from './seeded-fights.ts';
import { restlessTurn } from './seeded-play.ts';

describe('whole fights', () => {
  /** The attack an order makes first, with the weapon and options it uses. */
  function swing(b: Battle, a: Action): [Combatant, CombatWeapon, Combatant, AttackOptions] | null {
    if (a.kind === 'gang-attack') {
      const c = b.combatants.find((x) => x.id === a.actor) as Combatant;
      const { on, weapon } = c.team?.gang as { on: string; weapon: number };
      const gang = gangOn(b, on).flatMap((x) => (x === c ? [] : [x.id]));
      const target = b.combatants.find((x) => x.id === on) as Combatant;
      return [c, c.weapons[weapon] as CombatWeapon, target, { burst: a.burst === true, gang }];
    }
    if (a.kind !== 'attack' && a.kind !== 'fire-mount' && a.kind !== 'drone-attack') return null;
    const get = (id: string | null) => b.combatants.find((c) => c.id === id) as Combatant;
    const actor = get(a.kind === 'drone-attack' ? a.drone : a.actor);
    const w =
      a.kind === 'attack'
        ? actor.weapons[a.weapon]
        : a.kind === 'fire-mount'
          ? get(actor.aboard).weapons[a.mount]
          : actor.weapons[0];
    return [
      actor,
      w as CombatWeapon,
      get(a.target),
      a.kind === 'attack' ? { burst: a.burst === true } : {},
    ];
  }

  it.each(Object.keys(KINDS))('match the odds blow by blow: %s', (kind) => {
    let checked = 0;
    for (let i = 0; i < 3; i++) {
      const rng: Rng = createRng(`${kind}-odds-${i}`);
      const orders = createRng(`${kind}-odds-orders-${i}`);
      const b = (KINDS[kind] as (rng: Rng) => Battle)(rng);
      toPartyTurn(b, rng);
      for (let turn = 0; turn < 6 && !b.winner; turn++) {
        restlessTurn(b, rng, orders, (now, order) => {
          const s = swing(now, order);
          const odds = s && attackOdds(now, ...s);
          if (!odds) return;
          checked++;
          agree(odds, exactAttack(now, ...s), `${kind} ${i}: ${JSON.stringify(order)}`);
        });
        advance(b, rng);
      }
    }
    expect(checked).toBeGreaterThan(5);
  });
});
