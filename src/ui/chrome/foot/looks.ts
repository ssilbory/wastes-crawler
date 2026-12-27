import type { Operator } from '../../../data/schemas/cwn/index.ts';
import type { Battle } from '../../../game/cwn/combat/types.ts';
import { operatorLook, type OperatorLook } from '../../../render/pixel/operator.ts';
import { cwn } from '../data.ts';

/** The crew's portraits as they are now in the fight, by operator. */
export const looksOf = (b: Battle, operators: readonly Operator[]): Map<string, OperatorLook> =>
  new Map(
    operators.flatMap((o) => {
      const c = b.combatants.find((x) => x.id === o.id);
      return c ? [[o.id, operatorLook(cwn, { ...o, hp: Math.max(0, c.hp), maxHp: c.maxHp })]] : [];
    }),
  );
