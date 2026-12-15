// A camp plan (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Camp): a job for each
// operator, each job's check (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 2.3.0), the
// suggested plan, and the last plan confirmed, which travel's automatic camp reuses.
import type { CampJob, CampPlan, Operator, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { campDifficulty } from '../../../rules/cwn/camp.ts';
import { rollDice } from '../../../rules/dice.ts';
import type { Rng } from '../../../rules/rng.ts';
import { MEDKITS } from '../combat/setup.ts';
import { operatorSheet } from '../sheet.ts';
import { viewOf } from './map.ts';
import { strainRoom } from './strain.ts';
import { rigStats, type WastesContext } from './world.ts';

export const CAMP_JOBS: readonly CampJob[] = ['sleep', 'watch', 'rig', 'scavenge', 'patch'];

/** Each working job's skill and the attributes it may pair with (the better one counts). */
export const JOB_CHECKS: Record<
  Exclude<CampJob, 'sleep'>,
  { skill: string; attributes: readonly ('int' | 'dex' | 'wis')[] }
> = {
  watch: { skill: 'notice', attributes: ['wis'] },
  rig: { skill: 'fix', attributes: ['int'] },
  scavenge: { skill: 'survive', attributes: ['wis'] },
  patch: { skill: 'heal', attributes: ['int', 'dex'] },
};

/** 2.3.0: the skill, or -1 untrained, plus the better attribute modifier. */
export function jobBonus(ctx: WastesContext, o: Operator, job: Exclude<CampJob, 'sleep'>): number {
  const check = JOB_CHECKS[job];
  const mods = operatorSheet(ctx.data, ctx.rules, o).modifiers;
  return (o.skills[check.skill] ?? -1) + Math.max(...check.attributes.map((a) => mods[a]));
}

/** 2.3.0: a job's check, 2d6 plus its bonus. */
export function jobCheck(
  ctx: WastesContext,
  o: Operator,
  job: Exclude<CampJob, 'sleep'>,
  rng: Rng,
): number {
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

/** Operators first aid can help: hurt, with room for its point of System Strain (2.5.4). */
export const patients = (ctx: WastesContext, w: WastesWorld): Operator[] =>
  w.crew.filter((o) => o.hp < o.maxHp && strainRoom(ctx, w, o) >= 1);

/** Every operator in the crew with a job: the plan's, or sleep for the downed and the new. */
export function sanitizePlan(w: WastesWorld, plan: CampPlan): CampPlan {
  return Object.fromEntries(
    w.crew.map((o) => [o.id, canWork(o) ? (plan[o.id] ?? 'sleep') : 'sleep']),
  );
}

/** The best hands on the rig if damaged, first aid if needed, the watch, and scavenging. */
export function suggestCampPlan(ctx: WastesContext, w: WastesWorld): CampPlan {
  const plan: CampPlan = Object.fromEntries(w.crew.map((o) => [o.id, 'sleep']));
  let free = w.crew.filter(canWork);
  const take = (job: Exclude<CampJob, 'sleep'>, fits: (o: Operator) => boolean = () => true) => {
    const best = free
      .filter(fits)
      .reduce<Operator | null>(
        (top, o) => (top && jobBonus(ctx, top, job) >= jobBonus(ctx, o, job) ? top : o),
        null,
      );
    if (!best) return;
    plan[best.id] = job;
    free = free.filter((o) => o !== best);
  };
  if (w.rig.hp < rigStats(ctx, w).hp) take('rig');
  if (patients(ctx, w).length > 0) take('patch', hasMedkit);
  take('watch');
  take('scavenge');
  return plan;
}

/** The last plan confirmed, kept to the crew now, else the suggested one. */
export function planFor(ctx: WastesContext, w: WastesWorld): CampPlan {
  return w.campPlan ? sanitizePlan(w, w.campPlan) : suggestCampPlan(ctx, w);
}

/** Keeps the plan for travel's automatic camps. */
export function confirmPlan(w: WastesWorld, plan: CampPlan): void {
  w.campPlan = sanitizePlan(w, plan);
}
