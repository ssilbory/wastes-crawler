// Zombies in a fight (Sam's calls, docs/rules-adaptation.md, Chrome Wastes foes): bullets do half
// damage to the undead, a natural 20 drops them, infecting bites are marked for after the fight,
// and fire frightens those that fear it.
import { cwnSave } from '../../../rules/cwn/core.ts';
import { halfDamage } from '../../../rules/cwn/convert.ts';
import type { Rng } from '../../../rules/rng.ts';
import { flee, hurt } from './harm.ts';
import type { Battle, Combatant, CombatWeapon } from './types.ts';

/** Bullets: ranged weapons short of heavy ones. */
const bullets = (w: CombatWeapon) => !w.melee && !w.heavy;

/** Whether the target shrugs off half of what this weapon does: the undead and bullets. */
export const bulletsHalved = (weapon: CombatWeapon, target: Combatant): boolean =>
  target.zombie?.undead === true && bullets(weapon);

/** Half damage from bullets to the undead. */
export function zombieDamage(weapon: CombatWeapon, target: Combatant, damage: number): number {
  return bulletsHalved(weapon, target) ? halfDamage(damage) : damage;
}

/** Whether a natural 20 that hits kills it: only the undead. */
export const diesToHeadShot = (target: Combatant): boolean => target.zombie?.undead === true;

/** A natural 20 that hits an undead zombie kills it: true if it did. */
export function headShot(b: Battle, rng: Rng, natural: number, target: Combatant): boolean {
  if (natural !== 20 || !diesToHeadShot(target)) return false;
  b.log.push(`A head shot drops ${target.name}.`);
  hurt(b, rng, target, target.hp, false);
  return true;
}

/** An infecting bite that lands on an operator: they'll save after the fight. */
export function bite(b: Battle, attacker: Combatant, target: Combatant): void {
  if (!attacker.zombie?.infects || target.kind !== 'operator') return;
  if (!(b.bitten ?? []).includes(target.id)) b.bitten = [...(b.bitten ?? []), target.id];
}

/** A burning zombie's frenzy: -2 to hit. */
export const frenzyPenalty = (attacker: Combatant): number => (attacker.zombie?.frenzy ? -2 : 0);

/** Fire on a zombie that fears it: a save, or it flees; made, it frenzies while it burns. */
export function fireFright(b: Battle, rng: Rng, t: Combatant): void {
  const z = t.zombie;
  if (!z?.fearsFire || t.status !== 'up') return;
  // A boss can't flee it, so it burns either way.
  if (cwnSave(rng, t.physicalSave).success || !flee(t)) {
    z.frenzy = true;
    b.log.push(`${t.name} burns and comes on in a frenzy.`);
    return;
  }
  b.log.push(`${t.name} shrinks from the fire and flees.`);
}
