// Spirit powers that answer an attack (vendor/cwn-srd/ 6.2.8 Aura of Destruction, Myrmidon's
// Shield), with Sam's calls in docs/rules-adaptation.md (Chrome Wastes summoners).
import type { Rng } from '../../../rules/rng.ts';
import { hurt, isUp } from './harm.ts';
import type { Battle, Combatant, CombatWeapon } from './types.ts';
import { magicSave } from './arts.ts';

/** The damage a spirit's Aura of Destruction holds for whoever strikes it with this, or null. */
export const auraAgainst = (weapon: CombatWeapon, target: Combatant): number | null =>
  weapon.melee ? (target.spirit?.aura ?? null) : null;

/**
 * Aura of Destruction: whoever strikes the spirit in melee makes a Physical save (a proposed reading) or
 * takes its hit dice +2 first. False if that leaves the attacker unable to strike.
 */
export function braveAura(
  b: Battle,
  rng: Rng,
  attacker: Combatant,
  weapon: CombatWeapon,
  target: Combatant,
): boolean {
  const aura = auraAgainst(weapon, target);
  if (aura === null || magicSave(rng, attacker, attacker.physicalSave)) return true;
  b.log.push(`${target.name}'s aura sears ${attacker.name}.`);
  hurt(b, rng, attacker, aura, false);
  return isUp(attacker);
}

/** The spirit who would take a Traumatic Hit from this weapon for its summoner, if one is by them. */
export const guardOf = (
  b: Battle,
  target: Combatant,
  weapon: CombatWeapon,
): Combatant | undefined =>
  weapon.trauma
    ? b.combatants.find(
        (c) =>
          c.spirit?.summoner === target.id &&
          c.spirit.powers.includes('myrmidons-shield') &&
          c.band === target.band &&
          isUp(c),
      )
    : undefined;

/**
 * Myrmidon's Shield: a Traumatic Hit on the summoner, with the spirit in their band (10 meters),
 * lands as a regular hit; the spirit takes the Traumatic Hit itself. The damage the summoner takes.
 */
export function shieldHit(
  b: Battle,
  rng: Rng,
  target: Combatant,
  weapon: CombatWeapon,
  hit: { damage: number; traumatic: boolean },
): { damage: number; traumatic: boolean } {
  if (!hit.traumatic || !weapon.trauma) return hit;
  const guard = guardOf(b, target, weapon);
  if (!guard) return hit;
  b.log.push(`${guard.name} throws itself in front of ${target.name}.`);
  hurt(b, rng, guard, hit.damage, false);
  return { damage: Math.floor(hit.damage / weapon.trauma.rating), traumatic: false };
}
