// Chrome Wastes combat, on the Cities Without Number SRD (vendor/cwn-srd/): 2.4.2 Combat
// Initiative, 2.4.5 Combat Attack Rolls, 2.4.6 Damage, Trauma, and Shock (2.4.6.1 non-lethal,
// 2.4.6.3 Trauma, 2.4.6.4 Shock), and 3.3.1 Damage Soak.
import type { CwnShock, Trauma } from '../../data/schemas/cwn/index.ts';
import type { Dice } from '../../data/schemas/index.ts';
import { maxRoll, roll, rollDie } from '../dice.ts';
import type { Rng } from '../rng.ts';

/** 2.4.2: a side rolls 1d8 plus its best Dex modifier; NPC sides usually add nothing. PCs win ties. */
export function cwnInitiative(rng: Rng, bestDexModifier: number): number {
  return rollDie(rng, 8) + bestDexModifier;
}

/** 2.4.5: lacking even level-0 in the combat skill is -2 to hit. */
export const CWN_UNTRAINED_ATTACK = -2;

export interface CwnAttackInput {
  attackBonus: number;
  attributeModifier: number;
  /** Combat skill level, or null when untrained. NPCs pass 0 with their stat line's bonus as attackBonus. */
  skill: number | null;
  /** 2.4.5.2 situations, burst fire, and the like. */
  modifier?: number;
  /** The target's Melee or Ranged AC, as the attack is melee or ranged. */
  targetAc: number;
}

const attackTotal = (input: CwnAttackInput): number =>
  input.attackBonus +
  input.attributeModifier +
  (input.skill ?? CWN_UNTRAINED_ATTACK) +
  (input.modifier ?? 0);

/** 2.4.5: d20 plus bonuses, at or over the AC; natural rolls have no special effect. */
export function cwnAttack(
  rng: Rng,
  input: CwnAttackInput,
): { natural: number; score: number; hit: boolean } {
  const natural = rollDie(rng, 20);
  const score = natural + attackTotal(input);
  return { natural, score, hit: score >= input.targetAc };
}

/** 2.4.5: how many of the d20's faces hit, from 0 to 20. */
export const cwnHittingFaces = (input: CwnAttackInput): number =>
  Math.max(0, Math.min(20, 21 + attackTotal(input) - input.targetAc));

/** 2.4.6.3: the usual Trauma Target of an unarmored human. */
export const BASE_TRAUMA_TARGET = 6;

/** 2.4.6.3: the Trauma Die, plus any bonus, at or over the Trauma Target is a Traumatic Hit. */
export function rollTrauma(
  rng: Rng,
  trauma: Trauma,
  traumaTarget: number,
  bonus = 0,
): { roll: number; traumatic: boolean } {
  const total = roll(rng, trauma.die).total + bonus;
  return { roll: total, traumatic: total >= traumaTarget };
}

export interface CwnShockContext {
  /** The target's Melee AC. */
  meleeAc: number;
  /** Total Defense, Close Combatant, and the like. */
  immune: boolean;
  /** A riot shield or barrier ignores the first Shock each round. */
  shieldNegates: boolean;
}

/**
 * 2.4.6.4: Shock dealt on a missed melee attack against a Melee AC at or below the rating (any AC
 * for "-"): the rating plus the attribute modifier and bonuses that explicitly add to Shock.
 */
export function cwnShockDamage(
  shock: CwnShock | null,
  attributeModifier: number,
  shockBonus: number,
  ctx: CwnShockContext,
): number {
  if (!shock || ctx.immune || ctx.shieldNegates) return 0;
  if (shock.maxAc !== null && ctx.meleeAc > shock.maxAc) return 0;
  return Math.max(0, shock.damage + attributeModifier + shockBonus);
}

export interface CwnHitInput {
  dice: Dice;
  attributeModifier: number;
  /** Damage bonuses: Punch skill unarmed (2.4.6.2), Killing Blow, mods, burst fire. */
  bonus?: number;
  /** A gang's help (2.4.4 Swarm Attack), which can't take the damage past the usual most. */
  help?: number;
  /** Bonuses that also add to Shock, such as Killing Blow. */
  shockBonus?: number;
  /** Null for weapons that can't make Traumatic Hits. */
  trauma: Trauma | null;
  /** Added to the Trauma Die, such as Killing Blow's +1. */
  traumaBonus?: number;
  traumaTarget: number;
  /** 2.4.6.1: non-lethal attacks don't roll the Trauma Die. */
  nonLethal: boolean;
  /** The weapon's Shock, so a hit never does less than it would on a miss. */
  shock: CwnShock | null;
}

export interface CwnHit {
  /** The rolled damage, multiplied on a Traumatic Hit, before Soak. */
  damage: number;
  /** The Shock the same attack would deal on a miss; it goes straight to hit points. */
  shock: number;
  traumatic: boolean;
  traumaRoll: number | null;
}

/**
 * 2.4.6 and 2.4.6.3: the damage die plus the attribute modifier and bonuses, multiplied by the
 * Trauma Rating on a Traumatic Hit. The attack's Shock rides along, since a hit never does less
 * than the Shock would (2.4.6.4); applySoak enforces that.
 */
export function cwnHitDamage(rng: Rng, input: CwnHitInput, ctx: CwnShockContext): CwnHit {
  const rolled = Math.min(roll(rng, input.dice).total + (input.help ?? 0), maxRoll(input.dice));
  const base = Math.max(0, rolled + input.attributeModifier + (input.bonus ?? 0));
  const trauma =
    input.trauma && !input.nonLethal
      ? rollTrauma(rng, input.trauma, input.traumaTarget, input.traumaBonus ?? 0)
      : null;
  return {
    damage: trauma?.traumatic && input.trauma ? base * input.trauma.rating : base,
    shock: cwnShockDamage(input.shock, input.attributeModifier, input.shockBonus ?? 0, ctx),
    traumatic: trauma?.traumatic ?? false,
    traumaRoll: trauma?.roll ?? null,
  };
}

/**
 * 2.4.6 and 3.3.1: a hit's damage comes off the armor's remaining Damage Soak first; Soak spent
 * stays spent until the fight ends. Sam's call (docs/rules-adaptation.md, Chrome Wastes): Shock
 * goes through Soak, so a miss's Shock goes straight to hit points without calling this, and a
 * hit puts at least its Shock on hit points, whatever the Soak took (2.4.6.4).
 */
export function applySoak(
  hit: { damage: number; shock: number },
  soakLeft: number,
): { toHp: number; soakLeft: number } {
  const absorbed = Math.min(Math.max(0, soakLeft), hit.damage);
  return { toHp: Math.max(hit.damage - absorbed, hit.shock), soakLeft: soakLeft - absorbed };
}
