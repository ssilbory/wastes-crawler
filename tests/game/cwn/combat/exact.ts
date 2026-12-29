// What an attack really does, found by playing it with every d20 it could roll, to hold odds.ts to.
import { attack } from '../../../../src/game/cwn/combat/attack.ts';
import type { AttackOptions } from '../../../../src/game/cwn/combat/attack-numbers.ts';
import type { Battle, Combatant, CombatWeapon } from '../../../../src/game/cwn/combat/types.ts';
import type { Rng } from '../../../../src/rules/rng.ts';
import { nth } from './helpers.ts';

export interface Exact {
  hit: number;
  headShot: number;
  /** The least and most hit points lost to a hit that isn't a head shot; null if none can land. */
  damage: { min: number; max: number } | null;
  /** Every amount a miss can cost. */
  misses: number[];
}

const OUT = new Error('another d20');

/** Plays `run` on copies of the fight, once for every way its d20s could fall. */
export function exactly(b: Battle, targetId: string, run: (b: Battle, rng: Rng) => void): Exact {
  const out: Exact = { hit: 0, headShot: 0, damage: null, misses: [] };
  const from = b.log.length;
  const play = (d20s: number[], best: boolean): Battle | null => {
    const copy = structuredClone(b);
    const queue = [...d20s];
    const rng: Rng = {
      next: () => 0,
      state: () => [1, 2, 3, 4],
      int: (min, max) => {
        if (max !== 20) return best ? max : min;
        const face = queue.shift();
        if (face === undefined) throw OUT;
        return face;
      },
    };
    try {
      run(copy, rng);
    } catch (e) {
      if (e === OUT) return null;
      throw e;
    }
    return copy;
  };
  const lost = (after: Battle) =>
    (b.combatants.find((c) => c.id === targetId) as Combatant).hp -
    (after.combatants.find((c) => c.id === targetId) as Combatant).hp;
  const visit = (d20s: number[]) => {
    const low = play(d20s, false);
    if (!low) {
      for (let face = 1; face <= 20; face++) visit([...d20s, face]);
      return;
    }
    const share = 20 ** -d20s.length;
    const log = low.log.slice(from).join('\n');
    if (log.includes('head shot')) {
      out.hit += share;
      out.headShot += share;
    } else if (/ hits .* with /.test(log)) {
      out.hit += share;
      const min = lost(low);
      const max = lost(play(d20s, true) as Battle);
      out.damage = {
        min: Math.min(min, out.damage?.min ?? min),
        max: Math.max(max, out.damage?.max ?? max),
      };
    } else if (!out.misses.includes(lost(low))) out.misses.push(lost(low));
  };
  visit([]);
  return out;
}

/**
 * One attack, with the target too tough to fall and nothing between it and the damage, so what it
 * loses is what the odds promise: no Soak or Armor, no Traumatic Hits, no Shock Burst.
 */
export function exactAttack(
  b: Battle,
  attacker: Combatant,
  weapon: CombatWeapon,
  target: Combatant,
  options: AttackOptions = {},
): Exact {
  const holder = b.combatants.find((c) => c.weapons.includes(weapon)) as Combatant;
  const slot = holder.weapons.indexOf(weapon);
  const calm = structuredClone(b);
  const get = (x: Battle, id: string) => x.combatants.find((c) => c.id === id) as Combatant;
  get(calm, attacker.id).hp = 10_000;
  Object.assign(get(calm, target.id), { hp: 10_000, soak: 0, armor: 0, traumaTarget: 99 });
  const w = nth(get(calm, holder.id).weapons, slot);
  if (w.shockBurst) w.shockBurst.state = 'spent';
  return exactly(calm, target.id, (copy, rng) =>
    attack(
      copy,
      rng,
      get(copy, attacker.id),
      nth(get(copy, holder.id).weapons, slot),
      get(copy, target.id),
      options,
    ),
  );
}
