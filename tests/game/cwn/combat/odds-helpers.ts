// Weighing one attack in a test, with its odds held to what the attack really does.
import { expect } from 'vitest';
import type { AttackOptions } from '../../../../src/game/cwn/combat/attack-numbers.ts';
import { attackOdds, type AttackOdds } from '../../../../src/game/cwn/combat/odds.ts';
import type { Combatant, CombatWeapon } from '../../../../src/game/cwn/combat/types.ts';
import { exactAttack, type Exact } from './exact.ts';
import { battle, fighter, foe } from './helpers.ts';

export const graced = (patch: Partial<NonNullable<Combatant['graced']>> = {}) => ({
  level: 4,
  pavis: false,
  spiritbane: false,
  rerollRound: null,
  vitality: false,
  blades: [],
  conjuredRound: null,
  instinct: null,
  skill: null,
  ...patch,
});
export const spiritTraits = (aura: number | null = null): NonNullable<Combatant['spirit']> => ({
  summoner: 's',
  ritual: true,
  hitDice: 3,
  form: 'physical',
  powers: [],
  level: 3,
  readyRound: 1,
  uses: {},
  misleadRound: null,
  aura,
});
export const undead = { undead: true, infects: false, fearsFire: false, frenzy: false };

export function agree(odds: AttackOdds, real: Exact, what = ''): void {
  expect(odds.hit, what).toBeCloseTo(real.hit, 10);
  expect(odds.headShot, what).toBeCloseTo(real.headShot, 10);
  if (real.damage)
    expect({ min: odds.damage.min, max: odds.damage.max }, what).toEqual(real.damage);
  if (real.misses.length > 0) expect(real.misses, what).toEqual([odds.shock]);
}

/** The odds of one attack, checked against every d20 it could roll. */
export function weigh(
  attacker: Partial<Combatant>,
  w: CombatWeapon,
  target: Partial<Combatant> = {},
  options: AttackOptions = {},
  others: Combatant[] = [],
): AttackOdds {
  const a = fighter('a', { ...attacker, weapons: [w] });
  const t = foe('t', { rangedAc: 13, meleeAc: 13, ...target });
  const b = battle([a, t, ...others]);
  const before = structuredClone(b);
  const odds = attackOdds(b, a, w, t, options) as AttackOdds;
  expect(b).toEqual(before);
  agree(odds, exactAttack(b, a, w, t, options));
  return odds;
}

export const melee = { band: 'melee' } as const;
export const precog = (used = 0): Partial<Combatant> => ({
  spell: { ...fighter('x').spell, precog: true },
  dayUses: used > 0 ? { 'combat-precognition': used } : {},
});
