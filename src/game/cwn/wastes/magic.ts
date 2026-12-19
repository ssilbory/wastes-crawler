// Magic in the wastes between fights (vendor/cwn-srd/ 6.1.1 Effort each morning, 6.1.3.1
// preparing, 2.5.2 System Strain eased each night; 6.1.3.5 Heal Injury), with Sam's calls in
// docs/rules-adaptation.md (Chrome Wastes mages).
import type { Operator, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { roll } from '../../../rules/dice.ts';
import { healInjuryDice, spellLevel } from '../../../rules/cwn/magic.ts';
import type { Rng } from '../../../rules/rng.ts';
import { effortMaxOf, isMage, prepareSpells } from '../magic.ts';
import { operatorSheet } from '../sheet.ts';
import { strainRoom } from './strain.ts';
import { cureInfection } from './infection.ts';
import { morningSpirits } from './spirits.ts';
import { addLog, replaceOperator, type WastesContext } from './world.ts';
import { linksOf } from './links.ts';
import { member, needsRig, elsewhere, guardsOf } from './party.ts';
import { everyPatient, heal } from './patients.ts';

/** The mage's full Effort. */
export function effortMax(ctx: WastesContext, o: Operator): number {
  return effortMaxOf(ctx.data, o, operatorSheet(ctx.data, ctx.rules, o).modifiers, ctx.rules.mods);
}

/** 6.4.2: the day's Effort, less a point held by each linked magic item. */
export function effortCap(ctx: WastesContext, w: WastesWorld, o: Operator): number {
  return Math.max(0, effortMax(ctx, o) - linksOf(w, o.id));
}

/** Effort left today: a save from before magic counts as full. */
export function effortLeft(ctx: WastesContext, w: WastesWorld, o: Operator): number {
  return w.effort[o.id] ?? effortCap(ctx, w, o);
}

export { strainRoom };

/** Each mage's full Effort for the day, less what linked items hold. */
export function fullEffort(ctx: WastesContext, w: WastesWorld): Record<string, number> {
  return Object.fromEntries(w.crew.filter(isMage).map((o) => [o.id, effortCap(ctx, w, o)]));
}

/**
 * Each morning: Effort back (6.1.1), a point of Strain eased after rest (2.5.2), and the day's uses
 * gone, the guards' too.
 */
export function morningMagic(
  ctx: WastesContext,
  w: WastesWorld,
  rested: (id: string) => boolean = () => true,
): void {
  w.effort = fullEffort(ctx, w);
  // An infection stops Strain easing (Sam's call, 8f2).
  w.strain = Object.fromEntries(
    Object.entries(w.strain)
      .map(([id, s]) => [id, w.infected.includes(id) || !rested(id) ? s : s - 1] as const)
      .filter(([, s]) => s > 0),
  );
  w.spellUses = {};
  for (const g of guardsOf(w)) delete g.dayUses;
  morningSpirits(ctx, w);
}

/** An operator's uses today of spells whose Strain grows with use, by spell. */
export function usesOf(w: WastesWorld, id: string): Record<string, number> {
  const prefix = `${id}:`;
  return Object.fromEntries(
    Object.entries(w.spellUses)
      .filter(([k]) => k.startsWith(prefix))
      .map(([k, n]) => [k.slice(prefix.length), n]),
  );
}

/**
 * After a fight: Effort committed for the day stays spent (scene Effort comes back, 6.1.1), the
 * Strain taken stays, and so do the day's uses.
 */
export function magicAfterFight(
  w: WastesWorld,
  fighters: readonly {
    id: string;
    mage: { dayEffort: number; dayCommitted: number } | null;
    strain: { taken: number } | null;
    dayUses: Record<string, number>;
  }[],
): void {
  for (const c of fighters) {
    if (c.mage) w.effort = { ...w.effort, [c.id]: c.mage.dayEffort - c.mage.dayCommitted };
    if (c.strain && c.strain.taken > 0)
      w.strain = { ...w.strain, [c.id]: (w.strain[c.id] ?? 0) + c.strain.taken };
    for (const [spell, n] of Object.entries(c.dayUses)) w.spellUses[`${c.id}:${spell}`] = n;
  }
}

/** Sam's call: prepared spells change whenever none of the mage's Effort is committed. */
export function prepare(
  ctx: WastesContext,
  w: WastesWorld,
  id: string,
  spells: readonly string[],
): string | null {
  const o = member(w, id);
  if (!o) return elsewhere(w, id) ?? 'no such operator';
  if (effortLeft(ctx, w, o) < effortCap(ctx, w, o))
    return `${o.name} has Effort committed: wait for morning`;
  const r = prepareSpells(o, spells);
  if (!r.ok) return r.reason;
  replaceOperator(w, id, r.operator);
  addLog(w, `${o.name} prepares ${spells.length ? spells.join(', ') : 'no spells'}.`);
  return null;
}

/**
 * Mend Machine between fights (Sam's house spell, 8g): Effort for the day, and the rig regains a
 * d6 a spell level.
 */
export function castMendMachine(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  casterId: string,
  max: number,
): string | null {
  const caster = member(w, casterId);
  if (!caster) return elsewhere(w, casterId) ?? 'no such operator';
  const parked = needsRig(w);
  if (parked) return parked;
  if (!caster.prepared.includes('mend-machine'))
    return `${caster.name} hasn't prepared Mend Machine`;
  if (effortLeft(ctx, w, caster) < 1) return `${caster.name} has no Effort left today`;
  if (w.rig.hp >= max) return 'the rig is whole';
  const healed = Math.min(
    max - w.rig.hp,
    roll(rng, { count: spellLevel(caster.level), sides: 6, modifier: 0 }).total,
  );
  w.effort = { ...w.effort, [casterId]: effortLeft(ctx, w, caster) - 1 };
  w.rig.hp += healed;
  addLog(w, `${caster.name} mends the rig for ${healed}.`);
  return null;
}

/**
 * 6.1.3.5 Heal Injury between fights: Effort for the day, a d6 per three caster levels plus Heal
 * (untrained counts 0), one System Strain to the patient, and their Frailty gone.
 */
export function castHealInjury(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  casterId: string,
  targetId: string,
): string | null {
  const caster = member(w, casterId);
  const target = everyPatient(ctx, w).find((p) => p.id === targetId);
  if (!caster || !target)
    return elsewhere(w, casterId) ?? elsewhere(w, targetId) ?? 'no such operator';
  if (!caster.prepared.includes('heal-injury')) return `${caster.name} hasn't prepared Heal Injury`;
  if (effortLeft(ctx, w, caster) < 1) return `${caster.name} has no Effort left today`;
  if (target.room < 1) return `${target.name} can't bear more System Strain`;
  const frail = w.frail.some((f) => f.id === targetId);
  const infected = w.infected.includes(targetId);
  if (target.hp >= target.maxHp && !frail && !infected) return `${target.name} isn't hurt`;
  const healed =
    roll(rng, { count: healInjuryDice(caster.level), sides: 6, modifier: 0 }).total +
    Math.max(0, caster.skills.heal ?? 0);
  w.effort = { ...w.effort, [casterId]: effortLeft(ctx, w, caster) - 1 };
  w.frail = w.frail.filter((f) => f.id !== targetId);
  // Heal Injury burns out a zombie infection (Sam's call, 8f2).
  cureInfection(w, targetId, 'Heal Injury');
  heal(w, target, healed);
  addLog(
    w,
    `${caster.name} heals ${target.name} for ${healed}${frail ? ', and their Frailty with it' : ''}.`,
  );
  return null;
}
