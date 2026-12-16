// The checks behind a camp's jobs (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Camp): each
// job's skill and attributes (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 2.3.0), and who can
// do it.
import type { CampJob, Operator, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { campDifficulty } from '../../../rules/cwn/camp.ts';
import { rollDice } from '../../../rules/dice.ts';
import type { Rng } from '../../../rules/rng.ts';
import { MEDKITS } from '../combat/setup.ts';
import { operatorSheet } from '../sheet.ts';
import { viewOf } from './map.ts';
import type { WastesContext } from './world.ts';

/** The jobs with a check: mod work takes nights, not a roll (Sam's call, Gear mods). */
export type CheckedJob = Exclude<CampJob, 'sleep' | 'mod'>;

/** Each working job's skill and the attributes it may pair with (the better one counts). */
export const JOB_CHECKS: Record<
  CheckedJob,
  { skill: string; attributes: readonly ('int' | 'dex' | 'wis')[] }
> = {
  watch: { skill: 'notice', attributes: ['wis'] },
  rig: { skill: 'fix', attributes: ['int'] },
  scavenge: { skill: 'survive', attributes: ['wis'] },
  patch: { skill: 'heal', attributes: ['int', 'dex'] },
};

/** 2.3.0: the skill, or -1 untrained, plus the better attribute modifier. */
export function jobBonus(ctx: WastesContext, o: Operator, job: CheckedJob): number {
  const check = JOB_CHECKS[job];
  const mods = operatorSheet(ctx.data, ctx.rules, o).modifiers;
  return (o.skills[check.skill] ?? -1) + Math.max(...check.attributes.map((a) => mods[a]));
}

/** 2.3.0: a job's check, 2d6 plus its bonus. */
export function jobCheck(ctx: WastesContext, o: Operator, job: CheckedJob, rng: Rng): number {
  return rollDice(rng, 2, 6).reduce((a, b) => a + b, 0) + jobBonus(ctx, o, job);
}

/** The job checks' difficulty here: the content's base plus the map's depth. */
export const jobDifficulty = (ctx: WastesContext, w: WastesWorld): number =>
  campDifficulty(ctx.content.camp.difficulty, viewOf(ctx.content, w.map).map.depth);

/** Operators who can work tonight: those still on their feet. */
export const canWork = (o: Operator): boolean => o.hp > 0;

/** 2.5.4: first aid needs a medkit. */
export const hasMedkit = (o: Operator): boolean =>
  o.inventory.some((i) => i.kind === 'gear' && MEDKITS.includes(i.id));
