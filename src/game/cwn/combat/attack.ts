// One attack in a Chrome Wastes fight (vendor/cwn-srd/ 2.4.5 attack rolls and modifiers, 2.4.6
// damage, Trauma, and Shock, 2.5.1 and 2.5.6 falling) in range bands. Shock goes through Soak
// (Sam's call). Drones take Traumatic Hits only from weapons marked to (3.4.4 "!"; 2.4.6.3).
import {
  BURST_ROUNDS,
  distance,
  inMeleeModifier,
  rangeModifier,
} from '../../../rules/cwn/bands.ts';
import { applySoak, cwnAttack, cwnHitDamage, cwnShockDamage } from '../../../rules/cwn/combat.ts';
import {
  damageThroughArmor,
  WINDOW_FIRE_PENALTY,
  canHarmVehicle,
} from '../../../rules/cwn/vehicles.ts';
import {
  attackBonus,
  blowBonuses,
  bursting,
  disrupting,
  hitModifier,
  shockShielded,
  targetAc,
  UNARMED,
  unliving,
  type AttackOptions,
} from './attack-numbers.ts';
import { recordBlow, type BattleEvent } from './events.ts';
import { hurt, isUp, living, moving } from './harm.ts';
import { foresee } from './spell-state.ts';
import { coverOf } from './spots.ts';
import { takerOf, useMark } from './team.ts';
import { braveAura, shieldHit } from './spirit-guard.ts';
import { magicSave, spiritbaneReroll, withInstinct } from './arts.ts';
import { discharge } from './gear-actions.ts';
import { isMagicWeapon } from './weapon-lines.ts';
import { bite, headShot, zombieDamage } from './zombies.ts';
import { rollDice } from '../../../rules/dice.ts';
import type { Rng } from '../../../rules/rng.ts';
import type { Battle, Combatant, CombatWeapon, MageKit } from './types.ts';

export { driverOf, hurt, isUp, moving } from './harm.ts';
/** Everyone against this combatant, those who don't fight last: they're spared while others stand. */
export function foesOf(b: Battle, c: Combatant): Combatant[] {
  const foes = b.combatants.filter((x) => x.side !== c.side);
  const harmless = (x: Combatant) => x.kind === 'passenger';
  return [...foes.filter((x) => !harmless(x)), ...foes.filter(harmless)];
}

/** Whether an enemy stands with this combatant in the melee band. */
export function engaged(b: Battle, c: Combatant): boolean {
  return c.band === 'melee' && foesOf(b, c).some((f) => isUp(f) && f.band === 'melee');
}

/** 4.3.4 Blind: -4 to AC and melee hit rolls. */
export const BLIND_PENALTY = -4;

export type Aim = { ok: false; reason: string } | { ok: true; modifier: number };

/** Whether a weapon can reach a target now, and the hit modifier for range, melee, and cover. */
export function aim(b: Battle, attacker: Combatant, weapon: CombatWeapon, target: Combatant): Aim {
  if (target.aboard) return { ok: false, reason: 'inside a vehicle' };
  // 6.2.7: a Spirit Form only feels bare hands (and spells, magic, fire); Iron Eidolon turns all
  // but Heavy weapons and bare hands (6.2.8).
  const bare = weapon.id === UNARMED;
  // Blades of Will and magic weapons are magic, so they touch it too (6.3.1.1).
  if (target.spirit?.form === 'spirit' && !bare && !isMagicWeapon(weapon))
    return { ok: false, reason: 'only bare hands touch a spirit form' };
  if (target.spirit?.powers.includes('iron-eidolon') && !bare && !weapon.heavy)
    return { ok: false, reason: 'only heavy weapons hurt it' };
  if (
    target.kind === 'vehicle' &&
    !canHarmVehicle(target.immunity, {
      category: weapon.heavy ? 'heavy' : 'firearm',
      vsMachines: weapon.vsMachines,
    })
  ) {
    return { ok: false, reason: 'that can’t hurt the vehicle' };
  }
  const at = distance(attacker.band, target.band);
  // 4.3.4 Blind: no attacking at range, -4 to melee hits and to AC.
  const blind = (target.blinded ? -BLIND_PENALTY : 0) + (attacker.blinded ? BLIND_PENALTY : 0);
  if (weapon.melee) {
    return at === 'melee' ? { ok: true, modifier: blind } : { ok: false, reason: 'not in melee' };
  }
  if (attacker.blinded) return { ok: false, reason: 'blinded' };
  if (weapon.loaded !== null && weapon.loaded < 1) return { ok: false, reason: 'empty' };
  const range = weapon.range ? rangeModifier(weapon.range, at) : { ok: true as const, modifier: 0 };
  if (!range.ok) return { ok: false, reason: 'out of range' };
  let modifier = range.modifier + blind;
  if (engaged(b, attacker) && !(attacker.pistolsInMelee && !weapon.twoHanded)) {
    const close = inMeleeModifier(weapon.twoHanded);
    if (!close.ok) return { ok: false, reason: 'two-handed guns can’t fire in melee' };
    modifier += close.modifier;
  }
  modifier += coverOf(b, weapon, target);
  // 2.4.8: personal weapons fired out of a moving vehicle's windows.
  if (attacker.aboard && !weapon.mounted && moving(b, attacker.aboard))
    modifier += WINDOW_FIRE_PENALTY;
  return { ok: true, modifier };
}

/** Uses up a Dermal Armor's once-a-round Shock immunity, if it applies. */
function shockShield(c: Combatant, options: AttackOptions): boolean {
  if (!shockShielded(c, options)) return false;
  c.shockIgnoredThisRound = true;
  return true;
}

/** Rolls one attack and applies it, if aim() allows it. The caller has spent the action. */
export function attack(
  b: Battle,
  rng: Rng,
  attacker: Combatant,
  weapon: CombatWeapon,
  meant: Combatant,
  options: AttackOptions = {},
): void {
  if (!aim(b, attacker, weapon, meant).ok) return;
  // Whoever shields them stands in the same band, so the attack reaches them too.
  const target = takerOf(b, rng, attacker, weapon, meant);
  const sighted = aim(b, attacker, weapon, target) as { ok: true; modifier: number };
  const { gang } = options;
  const tell = (kind: BattleEvent['kind'], amount = 0) =>
    recordBlow(b, kind, attacker, target, amount, {
      ...(options.held && { held: true }),
      ...(gang && gang.length > 0 && { gang }),
      ...(target !== meant && { ward: meant.id }),
    });
  if (weapon.loaded !== null) weapon.loaded -= bursting(weapon, options) ? BURST_ROUNDS : 1;
  const modifier = sighted.modifier + hitModifier(b, attacker, weapon, target, options);
  useMark(b, attacker, weapon, target);
  const swing = () =>
    cwnAttack(rng, {
      attackBonus: attackBonus(attacker, weapon),
      attributeModifier: 0,
      skill: 0,
      modifier,
      targetAc: targetAc(b, weapon, target),
    });
  const bonus = blowBonuses(b, attacker, weapon, target, options);
  if (target.kind === 'vehicle')
    return hitVehicle(b, rng, attacker, weapon, target, swing(), bonus.damage);
  if (!braveAura(b, rng, attacker, weapon, target)) return;
  // Martial Instinct rolls twice while its rolls last (6.3.1.1).
  let roll = withInstinct(attacker, swing);
  // Combat Precognition: a miss is rolled again, the better kept (6.1.3.5).
  if (!roll.hit && foresee(b, attacker)) roll = swing();
  // Spiritbane: a missed spirit is swung at again for a point of Strain (6.3.1.1).
  if (!roll.hit && spiritbaneReroll(b, attacker, target)) roll = swing();
  const jolt = discharge(b, rng, attacker, weapon, roll.hit);
  // A natural 20 kills an undead zombie outright (Sam's call, 8f2).
  const hpBefore = target.hp;
  if (roll.hit && headShot(b, rng, roll.natural, target)) {
    tell('hit', hpBefore);
    return;
  }
  const shockBonus = bonus.shock + jolt.shock;
  const ctx = () => ({ meleeAc: bonus.shockAc, immune: bonus.shockImmune, shieldNegates: false });
  if (!roll.hit) {
    const shock = weapon.melee ? cwnShockDamage(weapon.shock, 0, shockBonus, ctx()) : 0;
    if (shock > 0 && shockShield(target, options)) {
      tell('turned');
      b.log.push(`${attacker.name} misses ${target.name}; their armor shrugs off the Shock.`);
      return;
    }
    tell(shock > 0 ? 'shock' : 'miss', shock);
    b.log.push(
      shock > 0
        ? `${attacker.name} misses ${target.name} but deals ${shock} Shock.`
        : `${attacker.name} misses ${target.name} with ${weapon.name}.`,
    );
    hurt(b, rng, target, shock, weapon.nonLethal);
    return;
  }
  const hit = cwnHitDamage(
    rng,
    {
      dice: weapon.damage,
      attributeModifier: 0,
      bonus: bonus.damage + jolt.damage,
      help: bonus.help,
      shockBonus,
      trauma: unliving(target) && !weapon.vsMachines ? null : weapon.trauma,
      traumaBonus: weapon.traumaBonus,
      traumaTarget: target.traumaTarget,
      nonLethal: weapon.nonLethal,
      shock: weapon.melee ? weapon.shock : null,
    },
    ctx(),
  );
  // Disrupt's charge rides the next punch (6.1.3.5).
  const touch = disrupting(attacker, weapon);
  const extra = touch ? disrupted(b, rng, touch, target) : 0;
  const shielded = shieldHit(b, rng, target, weapon, hit);
  // Bullets do half damage to the undead (Sam's call, 8f2).
  const landed = { ...shielded, damage: zombieDamage(weapon, target, shielded.damage) };
  bite(b, attacker, target);
  // The once-a-round Shock immunity goes only on a Shock floor that raises the damage (2.4.6.4).
  const bare = applySoak({ damage: landed.damage + extra, shock: 0 }, target.soak).toHp;
  const shock = hit.shock > bare && shockShield(target, options) ? 0 : hit.shock;
  const soaked = applySoak({ damage: landed.damage + extra, shock }, target.soak);
  target.soak = soaked.soakLeft;
  if (landed.traumatic) target.traumatized = true;
  tell(soaked.toHp > 0 ? 'hit' : 'turned', soaked.toHp);
  b.log.push(
    `${attacker.name} hits ${target.name} with ${weapon.name}${landed.traumatic ? ', a Traumatic Hit,' : ''} for ${soaked.toHp}` +
      (soaked.toHp < landed.damage ? ` (${landed.damage - soaked.toHp} soaked)` : '') +
      '.',
  );
  hurt(b, rng, target, soaked.toHp, weapon.nonLethal);
}

/** Disrupt's charge lands: a d8 a level more, unless a creature makes its Physical save. */
function disrupted(b: Battle, rng: Rng, mage: MageKit, target: Combatant): number {
  const d8s = mage.disrupt as number;
  mage.disrupt = null;
  if (living(target) && magicSave(rng, target, target.physicalSave)) {
    b.log.push(`${target.name} shrugs off the Disrupt.`);
    return 0;
  }
  const extra = rollDice(rng, d8s, 8).reduce((t, d) => t + d, 0);
  b.log.push(`The Disrupt tears into ${target.name} for ${extra} more.`);
  return extra;
}

/**
 * 2.4.8: Armor comes off the damage to a vehicle after any Traumatic Hit, which only
 * machine-breaking weapons make.
 */
function hitVehicle(
  b: Battle,
  rng: Rng,
  attacker: Combatant,
  weapon: CombatWeapon,
  v: Combatant,
  roll: { hit: boolean },
  bonus: number,
): void {
  const jolt = discharge(b, rng, attacker, weapon, roll.hit);
  if (!roll.hit) {
    recordBlow(b, 'miss', attacker, v);
    b.log.push(`${attacker.name} misses ${v.name} with ${weapon.name}.`);
    return;
  }
  const hit = cwnHitDamage(
    rng,
    {
      dice: weapon.damage,
      attributeModifier: 0,
      bonus: bonus + jolt.damage,
      trauma: weapon.vsMachines ? weapon.trauma : null,
      traumaBonus: weapon.traumaBonus,
      traumaTarget: v.traumaTarget,
      nonLethal: false,
      shock: null,
    },
    { meleeAc: v.meleeAc, immune: true, shieldNegates: false },
  );
  const through = damageThroughArmor(hit.damage, v.armor);
  recordBlow(b, through > 0 ? 'hit' : 'turned', attacker, v, through);
  b.log.push(
    `${attacker.name} hits ${v.name} with ${weapon.name}${hit.traumatic ? ', a Traumatic Hit,' : ''} for ${through}${through < hit.damage ? ` (${hit.damage - through} stopped by armor)` : ''}.`,
  );
  hurt(b, rng, v, through, false);
}
