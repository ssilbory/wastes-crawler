// A camp plan (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Camp): a job for each
// operator, each job's check (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 2.3.0), the
// suggested plan, and the last plan confirmed, which travel's automatic camp reuses.
import type { CampJob, CampPlan, Operator, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { canWork, hasMedkit, jobBonus, type CheckedJob } from './camp-checks.ts';
import { rentHere } from './gear-build.ts';
import { livePicks } from './mod-crew.ts';
import { canLead, modTeams, openProjects } from './mod-projects.ts';
import { onFoot, present } from './party.ts';
import { everyPatient, type Patient } from './patients.ts';
import { rigStats, type WastesContext } from './world.ts';

export const CAMP_JOBS: readonly CampJob[] = ['sleep', 'watch', 'rig', 'scavenge', 'patch', 'mod'];

/** The jobs a camp offers: those on the rig and at its Tool Rack need the rig there. */
export const campJobs = (w: WastesWorld): readonly CampJob[] =>
  onFoot(w) ? CAMP_JOBS.filter((j) => j !== 'rig' && j !== 'mod') : CAMP_JOBS;

/** Those first aid can help: hurt, with room for its point of System Strain (2.5.4). */
export const patients = (ctx: WastesContext, w: WastesWorld): Patient[] =>
  everyPatient(ctx, w).filter((p) => p.hp < p.maxHp && p.room >= 1);

/**
 * Every operator at the camp with a job: the plan's, or sleep for the downed and the new, for a job
 * the camp doesn't offer, and for the mod job once no project is left.
 */
export function sanitizePlan(ctx: WastesContext, w: WastesWorld, plan: CampPlan): CampPlan {
  const open = openProjects(ctx, w);
  const jobs = campJobs(w);
  const job = (o: Operator): CampJob => {
    const given = canWork(o) ? (plan[o.id] ?? 'sleep') : 'sleep';
    if (!jobs.includes(given)) return 'sleep';
    return given === 'mod' && open.length === 0 ? 'sleep' : given;
  };
  return Object.fromEntries(present(w).map((o) => [o.id, job(o)]));
}

/**
 * The best hands on the rig if damaged, first aid if needed, the watch, a tech on each mod under
 * way with a working Tool Rack, and scavenging.
 */
export function suggestCampPlan(ctx: WastesContext, w: WastesWorld): CampPlan {
  const crew = present(w);
  const plan: CampPlan = Object.fromEntries(crew.map((o) => [o.id, 'sleep']));
  let free = crew.filter(canWork);
  const take = (job: CheckedJob, fits: (o: Operator) => boolean = () => true) => {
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
  if (!onFoot(w) && w.rig.hp < rigStats(ctx, w).hp) take('rig');
  if (patients(ctx, w).length > 0) take('patch', hasMedkit);
  take('watch');
  const projects = rentHere(ctx, w, 'weapon') === null ? [] : openProjects(ctx, w);
  const teams = modTeams(free, projects, w.modWork);
  for (const p of projects) {
    const tech = free.find((o) => teams.get(o.id) === p && canLead(o, p));
    if (tech) plan[tech.id] = 'mod';
  }
  free = free.filter((o) => plan[o.id] !== 'mod');
  take('scavenge');
  return plan;
}

/** The last plan confirmed, kept to the crew now, else the suggested one. */
export function planFor(ctx: WastesContext, w: WastesWorld): CampPlan {
  return w.campPlan ? sanitizePlan(ctx, w, w.campPlan) : suggestCampPlan(ctx, w);
}

/**
 * Keeps the plan, and who works on which mod, for travel's automatic camps. A party on foot plans
 * only for itself, so the jobs of those at the rig are kept.
 */
export function confirmPlan(
  ctx: WastesContext,
  w: WastesWorld,
  plan: CampPlan,
  modWork: WastesWorld['modWork'] = w.modWork,
): void {
  const jobs = sanitizePlan(ctx, w, plan);
  w.campPlan = w.away ? { ...w.campPlan, ...jobs } : jobs;
  w.modWork = livePicks(w, modWork);
}
