// The combat mods in a fight (vendor/cwn-srd/ 3.4.5 Shock Burst and Thermal Charge, On Turn actions;
// 3.3.4 Biostabilizing), with Sam's calls in docs/rules-adaptation.md (Chrome Wastes: Gear mods).
import { cwnSkillCheck } from '../../../rules/cwn/core.ts';
import { roll } from '../../../rules/dice.ts';
import type { Rng } from '../../../rules/rng.ts';
import type { Biomonitor } from './gear-kit.ts';
import type { Battle, Combatant, CombatWeapon } from './types.ts';

/** An On Turn action with a modded weapon: no Main or Move action. */
export interface GearAction {
  kind: 'shock-burst' | 'thermal-charge';
  actor: string;
  weapon: number;
}

export const isGearAction = (a: { kind: string }): a is GearAction =>
  a.kind === 'shock-burst' || a.kind === 'thermal-charge';

export function gearWhyNot(actor: Combatant, a: GearAction): string | null {
  const weapon = actor.weapons[a.weapon];
  if (a.kind === 'shock-burst') {
    const burst = weapon?.shockBurst;
    if (!burst) return 'no Shock Burst on that';
    if (burst.state === 'armed') return 'already armed';
    return burst.state === 'spent' ? 'used this fight' : null;
  }
  const cells = weapon?.heat;
  if (!cells) return 'no Thermal Charge on that';
  if (cells.lit) return 'already lit';
  return cells.fights > 0 ? null : `the cells are cooling (${cells.wait} min)`;
}

/** Takes the action; the caller has checked gearWhyNot. */
export function gearAct(b: Battle, actor: Combatant, a: GearAction): void {
  const weapon = actor.weapons[a.weapon] as CombatWeapon;
  if (a.kind === 'shock-burst') {
    (weapon.shockBurst as NonNullable<CombatWeapon['shockBurst']>).state = 'armed';
    b.log.push(`${actor.name} charges ${weapon.name} for a Shock Burst.`);
    return;
  }
  const cells = weapon.heat as NonNullable<CombatWeapon['heat']>;
  cells.lit = true;
  weapon.damageBonus += cells.damage;
  weapon.shockBonus += cells.shock;
  if (weapon.toxin) weapon.toxin = { ...weapon.toxin, damage: cells.toxin };
  b.log.push(`${actor.name} lights the heat cells in ${weapon.name}.`);
}

/** An armed Shock Burst goes with the attack: damage added to a hit, or Shock to a miss. */
export function discharge(
  b: Battle,
  rng: Rng,
  attacker: Combatant,
  weapon: CombatWeapon,
  hit: boolean,
): { damage: number; shock: number } {
  const burst = weapon.shockBurst;
  if (burst?.state !== 'armed') return { damage: 0, shock: 0 };
  burst.state = 'spent';
  const damage = hit ? roll(rng, burst.damage).total : 0;
  b.log.push(`${attacker.name}'s Shock Burst goes off${hit ? ` for ${damage} more` : ''}.`);
  return { damage, shock: hit ? 0 : burst.shock };
}

/** 3.3.4: the suit's drugs against the wound; the caller counts the try. */
export function triesDrugs(rng: Rng, suit: Pick<Biomonitor, 'bonus' | 'difficulty'>): boolean {
  return cwnSkillCheck(rng, 0, suit.bonus, suit.difficulty).success;
}

/** The suit of someone who has just fallen Mortally Wounded stabilizes them, if it can. */
export function biostabilize(b: Battle, rng: Rng, c: Combatant): void {
  const suit = c.biomonitor;
  if (!suit || suit.tried || c.frail) return;
  suit.tried = true;
  const saved = triesDrugs(rng, suit);
  if (saved) c.status = 'stable';
  b.log.push(
    saved
      ? `${c.name}'s suit floods them with trauma drugs: stable.`
      : `${c.name}'s suit floods them with trauma drugs, to no effect.`,
  );
}
