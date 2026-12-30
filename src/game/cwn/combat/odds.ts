// What an attack would likely do, weighed without rolling or changing anything (vendor/cwn-srd/
// 2.4.5 attack rolls, 2.4.6 damage, Trauma, and Shock): the numbers the fight screen shows beside
// an order. They come from the helpers attack() rolls with, so the two agree.
import type { Dice } from '../../../data/schemas/index.ts';
import { cwnHittingFaces, cwnShockDamage } from '../../../rules/cwn/combat.ts';
import { maxRoll, minRoll } from '../../../rules/dice.ts';
import { canStrikeAgain, instinctLeft } from './arts.ts';
import { aim } from './attack.ts';
import {
  attackBonus,
  blowBonuses,
  disrupting,
  hitModifier,
  pinPenalty,
  shockShielded,
  targetAc,
  type AttackOptions,
} from './attack-numbers.ts';
import { living } from './harm.ts';
import { shieldOdds } from './team.ts';
import { foresightStrain } from './spell-state.ts';
import { auraAgainst, guardOf } from './spirit-guard.ts';
import type { Battle, Combatant, CombatWeapon } from './types.ts';
import { diesToHeadShot, bulletsHalved, zombieDamage } from './zombies.ts';

/** What the numbers leave out, for the screen to say beside them. */
export type OddsNote =
  /** Aura of Destruction: a Physical save or this much damage, before the attack (6.2.8). */
  | { kind: 'aura'; damage: number }
  /** An armed Shock Burst goes off too: this much on top of a hit's damage, or of a miss's Shock. */
  | { kind: 'shock-burst'; damage: Dice; shock: number }
  /** The target can save against Disrupt's dice, which are the last of the damage dice. */
  | { kind: 'disrupt-save' }
  /** Bullets do half damage to the undead: the range is halved, the dice aren't. */
  | { kind: 'half-damage' }
  /** A spirit takes a Traumatic Hit for the target, who takes a regular one (6.2.8). */
  | { kind: 'guarded'; by: string }
  /** Someone may take the attack for the target, on this chance (2.4.4 Screen an Ally). */
  | { kind: 'shielded'; by: string[]; chance: number }
  /** The attacker is pinned down, which is in the chance to hit already (Pin). */
  | { kind: 'pinned'; hit: number }
  /** A gang's help is in the dice, but takes them no higher than this (2.4.4 Swarm Attack). */
  | { kind: 'capped'; most: number }
  /** A vehicle's Armor, still to come off the damage (2.4.8). */
  | { kind: 'armor'; armor: number };

export interface AttackOdds {
  /** The chance it hits, 0 to 1, with every reroll it would get. */
  hit: number;
  /** The chance it is a head shot, which kills outright whatever the damage; part of `hit`. */
  headShot: number;
  /**
   * Any other hit's damage before Armor, Trauma, and Soak, which never takes it below its Shock
   * (2.4.6.4), and the dice that make it. An armed Shock Burst's dice are only in its note.
   */
  damage: { min: number; max: number; dice: Dice[] };
  /** The Shock a miss deals, straight to hit points, without what an armed Shock Burst adds. */
  shock: number;
  notes: OddsNote[];
}

/** The d20s an attack can take: the first go's, keeping the best, and one more for each reroll. */
function goes(b: Battle, attacker: Combatant, target: Combatant): { first: number; more: number } {
  if (target.kind === 'vehicle') return { first: 1, more: 0 };
  const foresight = foresightStrain(attacker);
  return {
    first: instinctLeft(attacker) > 0 ? 2 : 1,
    // Precognition's Strain is taken first, and may leave no room for Spiritbane's.
    more:
      (foresight === null ? 0 : 1) + (canStrikeAgain(b, attacker, target, foresight ?? 0) ? 1 : 0),
  };
}

/** The chance that the roll that counts is a natural 20, when a 20 hits. */
function naturalTwenty(miss: number, { first, more }: { first: number; more: number }): number {
  let chance = 1 - (19 / 20) ** first;
  for (let i = 0; i < more; i++) chance += miss ** (first + i) / 20;
  return chance;
}

/**
 * One attack's odds, or null if it can't reach the target (aim); vehicles are weighed too. A
 * charge is weighed as it lands, with both in melee. Whether the order is legal is whyNot()'s to
 * say, and an NPC's several attacks each have these odds only until a reroll is spent.
 */
export function attackOdds(
  b: Battle,
  attacker: Combatant,
  weapon: CombatWeapon,
  target: Combatant,
  options: AttackOptions = {},
): AttackOdds | null {
  const sighted = options.charge
    ? aim(b, { ...attacker, band: 'melee' }, weapon, { ...target, band: 'melee' })
    : aim(b, attacker, weapon, target);
  if (!sighted.ok) return null;
  const miss =
    1 -
    cwnHittingFaces({
      attackBonus: attackBonus(attacker, weapon),
      attributeModifier: 0,
      skill: 0,
      modifier: sighted.modifier + hitModifier(b, attacker, weapon, target, options),
      targetAc: targetAc(b, weapon, target),
    }) /
      20;
  const rolls = goes(b, attacker, target);
  const bonus = blowBonuses(b, attacker, weapon, target, options);
  const shock =
    weapon.melee && !shockShielded(target, options)
      ? cwnShockDamage(weapon.shock, 0, bonus.shock, {
          meleeAc: bonus.shockAc,
          immune: bonus.shockImmune,
          shieldNegates: false,
        })
      : 0;
  const dice: Dice = { ...weapon.damage, modifier: weapon.damage.modifier + bonus.damage };
  const landed = (n: number) => zombieDamage(weapon, target, Math.max(0, n));
  const eights = target.kind === 'vehicle' ? null : disrupting(attacker, weapon)?.disrupt;
  const disrupt: Dice | null = eights ? { count: eights, sides: 8, modifier: 0 } : null;
  const saves = disrupt !== null && living(target);
  // A gang's help never takes the damage past the usual most (2.4.4 Swarm Attack).
  const least = Math.min(minRoll(dice) + bonus.help, maxRoll(dice));
  const range = {
    min: landed(least) + (disrupt && !saves ? minRoll(disrupt) : 0),
    max: landed(maxRoll(dice)) + (disrupt ? maxRoll(disrupt) : 0),
  };
  const aura = auraAgainst(weapon, target);
  const burst = weapon.shockBurst?.state === 'armed' ? weapon.shockBurst : null;
  const shield = shieldOdds(b, attacker, weapon, target);
  const guard = weapon.nonLethal ? undefined : guardOf(b, target, weapon);
  return {
    hit: 1 - miss ** (rolls.first + rolls.more),
    headShot: diesToHeadShot(target) && miss < 1 ? naturalTwenty(miss, rolls) : 0,
    damage: {
      // A hit never does less than its Shock would (2.4.6.4).
      min: Math.max(range.min, shock),
      max: Math.max(range.max, shock),
      dice: [{ ...dice, modifier: dice.modifier + bonus.help }, ...(disrupt ? [disrupt] : [])],
    },
    shock,
    notes: [
      ...(attacker.pinned && !weapon.melee
        ? [{ kind: 'pinned', hit: pinPenalty(attacker) } as const]
        : []),
      ...(bonus.help > 0 ? [{ kind: 'capped', most: maxRoll(dice) } as const] : []),
      ...(aura === null ? [] : [{ kind: 'aura', damage: aura } as const]),
      ...(burst
        ? [{ kind: 'shock-burst', damage: { ...burst.damage }, shock: burst.shock } as const]
        : []),
      ...(saves ? [{ kind: 'disrupt-save' } as const] : []),
      ...(bulletsHalved(weapon, target) ? [{ kind: 'half-damage' } as const] : []),
      ...(guard ? [{ kind: 'guarded', by: guard.name } as const] : []),
      ...(shield ? [{ kind: 'shielded', ...shield } as const] : []),
      ...(target.armor > 0 ? [{ kind: 'armor', armor: target.armor } as const] : []),
    ],
  };
}
