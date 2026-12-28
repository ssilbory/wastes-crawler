// Covering fire over a whole range band (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 3.4.1.2;
// Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Covering fire): who is caught in it, what it
// does to each, and the odds of it.
import type { Dice } from '../../../data/schemas/index.ts';
import { distance, type Band } from '../../../rules/cwn/bands.ts';
import { applySoak, rollTrauma } from '../../../rules/cwn/combat.ts';
import { cwnSave, cwnSaveFails } from '../../../rules/cwn/core.ts';
import { halfUp, inNormalRange, SUPPRESS_ROUNDS } from '../../../rules/cwn/fire.ts';
import { maxRoll, minRoll, roll } from '../../../rules/dice.ts';
import type { Rng } from '../../../rules/rng.ts';
import { blowBonuses, unliving } from './attack-numbers.ts';
import { aim } from './attack.ts';
import { recordBlow, type BattleEvent } from './events.ts';
import { hurt, isUp } from './harm.ts';
import { shieldHit } from './spirit-guard.ts';
import { spotOf } from './spots.ts';
import type { Battle, Combatant, CombatWeapon } from './types.ts';
import { zombieDamage } from './zombies.ts';

/** Who in a band covering fire would reach, and who there is safe behind heavy cover. */
export interface Caught {
  caught: Combatant[];
  safe: Combatant[];
}

/** Everyone up on the other side in a band, in the order they stand in the fight. */
const across = (b: Battle, c: Combatant, band: Band): Combatant[] =>
  b.combatants.filter((t) => t.side !== c.side && isUp(t) && t.band === band);

export function inBand(b: Battle, c: Combatant, w: CombatWeapon, band: Band): Caught {
  const there = across(b, c, band).filter((t) => aim(b, c, w, t).ok);
  const heavy = (t: Combatant) => spotOf(b, t)?.cover === 'heavy';
  return { caught: there.filter((t) => !heavy(t)), safe: there.filter(heavy) };
}

/** Why a band can't be raked from here, or null; the gun and its rounds aside. */
export function bandProblem(b: Battle, c: Combatant, w: CombatWeapon, band: Band): string | null {
  if (!inNormalRange(w.range, distance(c.band, band))) return 'past its normal range';
  if (band === 'melee' && b.combatants.some((x) => x.side === c.side && isUp(x) && x.band === band))
    return 'a friend is in the way';
  const there = across(b, c, band);
  if (there.length === 0) return 'no one there';
  const { caught, safe } = inBand(b, c, w, band);
  if (caught.length > 0) return null;
  if (safe.length > 0) return 'they’re all behind heavy cover';
  return (aim(b, c, w, there[0] as Combatant) as { reason: string }).reason;
}

/** What covering fire does to someone caught in it, once they fail to get down. */
function strike(b: Battle, rng: Rng, c: Combatant, w: CombatWeapon, t: Combatant, half: number) {
  const trauma = w.nonLethal || (unliving(t) && !w.vsMachines) ? null : w.trauma;
  const traumatic =
    trauma !== null && rollTrauma(rng, trauma, t.traumaTarget, w.traumaBonus).traumatic;
  const damage = traumatic ? half * (trauma as NonNullable<typeof trauma>).rating : half;
  const hit = shieldHit(b, rng, t, w, { damage, traumatic });
  const landed = zombieDamage(w, t, hit.damage);
  const { toHp, soakLeft } = applySoak({ damage: landed, shock: 0 }, t.soak);
  t.soak = soakLeft;
  if (hit.traumatic) t.traumatized = true;
  return { toHp, landed, traumatic: hit.traumatic };
}

/**
 * Rakes a band: one roll of the weapon's damage, then for each of those caught, in the order they
 * stand in the fight, an Evasion save, and a Trauma Die if it fails. The caller has checked it.
 */
export function rake(b: Battle, rng: Rng, c: Combatant, w: CombatWeapon, band: Band): void {
  const { caught } = inBand(b, c, w, band);
  if (w.loaded !== null) w.loaded -= SUPPRESS_ROUNDS;
  b.log.push(`${c.name} rakes ${band} range with ${w.name}.`);
  const rolled = roll(rng, w.damage).total;
  const no = b.events?.length ?? 0;
  for (const t of caught) {
    // A spirit may have fallen already, guarding its summoner.
    if (!isUp(t)) continue;
    const tell = (kind: BattleEvent['kind'], amount = 0) =>
      recordBlow(b, kind, c, t, amount, { rake: { no, band } });
    if (cwnSave(rng, t.evasionSave).success) {
      tell('miss');
      b.log.push(`${t.name} gets down in time.`);
      continue;
    }
    const half = halfUp(rolled + blowBonuses(b, c, w, t, {}).damage);
    const { toHp, landed, traumatic } = strike(b, rng, c, w, t, half);
    tell(toHp > 0 ? 'hit' : 'turned', toHp);
    b.log.push(
      `${t.name} is caught in it${traumatic ? ', a Traumatic Hit,' : ''} for ${toHp}` +
        (toHp < landed ? ` (${landed - toHp} soaked)` : '') +
        '.',
    );
    hurt(b, rng, t, toHp, w.nonLethal);
  }
}

/** Covering fire as it would likely go, for the screen and for choosing it. */
export interface RakeOdds {
  /** Everyone caught, each with the chance they fail to get down, and the damage before Soak. */
  caught: { id: string; name: string; chance: number; min: number; max: number }[];
  /** Those there who are safe behind heavy cover, by name. */
  safe: string[];
  /** The weapon's dice, which it does half of. */
  dice: Dice;
}

export function rakeOdds(b: Battle, c: Combatant, w: CombatWeapon, band: Band): RakeOdds {
  const { caught, safe } = inBand(b, c, w, band);
  const half = (t: Combatant, n: number) =>
    zombieDamage(w, t, halfUp(n + blowBonuses(b, c, w, t, {}).damage));
  return {
    caught: caught.map((t) => ({
      ...{ id: t.id, name: t.name, chance: cwnSaveFails(t.evasionSave) },
      ...{ min: half(t, minRoll(w.damage)), max: half(t, maxRoll(w.damage)) },
    })),
    safe: safe.map((t) => t.name),
    dice: { ...w.damage, modifier: w.damage.modifier + w.damageBonus },
  };
}
