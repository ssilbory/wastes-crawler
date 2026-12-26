// The numbers an attack goes in with (vendor/cwn-srd/ 2.4.5 attack rolls and modifiers, 2.4.6
// damage and Shock), worked out without rolling or changing anything: attack.ts rolls them and
// odds.ts weighs them.
import { BURST_BONUS, CHARGE_AC, CHARGE_HIT, TOTAL_DEFENSE_AC } from '../../../rules/cwn/bands.ts';
import { vehicleAc } from '../../../rules/cwn/vehicles.ts';
import { spiritbaneBonus } from './arts.ts';
import { driverOf, moving } from './harm.ts';
import { GHOST_AC, GHOST_HIT, possessed } from './possession.ts';
import { spellBonus } from './spell-state.ts';
import type { Battle, Combatant, CombatWeapon, MageKit } from './types.ts';
import { frenzyPenalty } from './zombies.ts';

export const UNARMED = 'unarmed-attack';

export interface AttackOptions {
  burst?: boolean;
  charge?: boolean;
}

/** Whether the attack is a burst: asked for, from a gun that fires them (3.4.1.1). */
export const bursting = (weapon: CombatWeapon, options: AttackOptions): boolean =>
  options.burst === true && weapon.burst;

/** The mage whose Disrupt rides this punch, or null (6.1.3.5). */
export const disrupting = (attacker: Combatant, weapon: CombatWeapon): MageKit | null =>
  weapon.id === UNARMED && attacker.mage?.disrupt != null ? attacker.mage : null;

/** A mounted gun hits with its gunner's bonus (3.9.3); any other weapon with its own. */
export const attackBonus = (attacker: Combatant, weapon: CombatWeapon): number =>
  weapon.mounted ? attacker.gunnery : weapon.hit;

/** What the attack adds to its hit roll besides the attack bonus and what aim() found. */
export function hitModifier(
  b: Battle,
  attacker: Combatant,
  weapon: CombatWeapon,
  options: AttackOptions,
): number {
  return (
    (bursting(weapon, options) ? BURST_BONUS : 0) +
    (options.charge ? CHARGE_HIT : 0) +
    // Bless and Curse (6.1.3.5) count on hit rolls, damage, and Shock.
    spellBonus(b, attacker) +
    // Disrupt's punch adds Cast to hit (6.1.3.5).
    (disrupting(attacker, weapon)?.cast ?? 0) +
    frenzyPenalty(attacker) +
    // A machine spirit in the vehicle steadies its mounted guns (8g).
    (weapon.mounted && attacker.aboard && possessed(b, attacker.aboard) ? GHOST_HIT : 0)
  );
}

/**
 * The AC the attack must reach. 2.4.8: a vehicle's rises by its driver's Drive while it moves and
 * drops by 4 when it doesn't.
 */
export function targetAc(b: Battle, weapon: CombatWeapon, target: Combatant): number {
  if (target.kind === 'vehicle')
    return (
      vehicleAc(
        target.rangedAc,
        moving(b, target.id),
        driverOf(b, target.id)?.skills.drive ?? null,
      ) +
      // A machine spirit aboard adds to it (8g).
      (possessed(b, target.id) ? GHOST_AC : 0)
    );
  return (
    (weapon.melee ? target.meleeAc : target.rangedAc) +
    (target.totalDefense ? TOTAL_DEFENSE_AC : 0) +
    (target.charging ? CHARGE_AC : 0)
  );
}

/** Drones and machines, which poison and most Traumatic Hits can't touch (3.4.4 "!", 3.4.5). */
export const unliving = (target: Combatant): boolean =>
  target.kind === 'drone' || target.kind === 'machine';

/** What the attack adds to its damage and its Shock, and whether the target feels Shock at all. */
export function blowBonuses(
  b: Battle,
  attacker: Combatant,
  weapon: CombatWeapon,
  target: Combatant,
  options: AttackOptions,
): { damage: number; shock: number; shockImmune: boolean } {
  // 3.4.1.1: a burst adds +2 to damage, against vehicles too.
  const damage = weapon.damageBonus + (bursting(weapon, options) ? BURST_BONUS : 0);
  if (target.kind === 'vehicle') return { damage, shock: 0, shockImmune: true };
  const magic = spellBonus(b, attacker) + spiritbaneBonus(attacker, target);
  const venom = unliving(target) ? undefined : weapon.toxin;
  return {
    damage: damage + (venom?.damage ?? 0) + magic,
    shock: weapon.shockBonus + (venom?.shock ?? 0) + magic,
    shockImmune: target.totalDefense || (weapon.melee && target.ignoresMeleeShock),
  };
}

/** Whether Dermal Armor's once-a-round Shock immunity is still to be used. */
export const shockShielded = (c: Combatant): boolean =>
  c.ignoresFirstShock && !c.shockIgnoredThisRound;
