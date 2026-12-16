// Which jobs can be taken (docs/rules-adaptation.md, Chrome Wastes: Jobs): what each waits on, the
// crew level and the seat it needs, and the steps the world already shows done.
import type { Job, JobObjective, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { hexKey } from '../../../rules/hex.ts';
import * as core from '../../quests/core.ts';
import { crawlSite, epochOf } from '../crawl/levels.ts';
import { needsRig } from '../wastes/party.ts';
import { seatFree } from '../wastes/passengers.ts';
import type { WastesContext } from '../wastes/world.ts';
import { jobOf, placeOf } from './content.ts';

/** The living operators' average level, rounded. */
const crewLevel = (w: WastesWorld): number =>
  Math.round(w.crew.reduce((sum, o) => sum + o.level, 0) / w.crew.length);

/**
 * Whether the world already shows a step done. A passenger or cargo gets there in the rig, and
 * cargo lost on foot never does.
 */
export function met(ctx: WastesContext, w: WastesWorld, job: string, o: JobObjective): boolean {
  if (o.kind === 'kill') return w.ladder.beaten.includes(o.rung);
  if (o.kind === 'fetch') return false;
  if (o.kind === 'clear') {
    const state = w.sites[o.site];
    // A site restocked since it was cleared has foes again.
    return state?.cleared === true && state.epoch === epochOf(ctx, w, crawlSite(ctx, o.site));
  }
  if (w.away) return false;
  if (o.kind === 'deliver' && !w.stash.cargo.some((c) => c.job === job && c.item === o.item))
    return false;
  const { map, site } = placeOf(ctx.content, o.to);
  return map.id === w.map && hexKey(site) === hexKey(w.position);
}

/** What this game lets the quest engine offer, and when. */
export const jobRules = (ctx: WastesContext): core.QuestRules<WastesWorld, Job> => ({
  words: { party: 'crew', quest: 'job' },
  quest: (id) => jobOf(ctx.jobs, id),
  level: crewLevel,
  again: (_, ended) => ended.status === 'failed' && !ended.lost,
  blocked: () => null,
  // A beaten boss opens the jobs after its own, taken or not.
  passed: (w, job) => job.objectives.every((o) => o.kind === 'kill' && met(ctx, w, job.id, o)),
});

/** Who a job brings along, if it's an escort: only its first step can be one (jobs-check.ts). */
export const escortOf = (job: Job): Extract<JobObjective, { kind: 'escort' }> | null =>
  job.objectives[0]?.kind === 'escort' ? job.objectives[0] : null;

/** Why a job's escort can't board, or null: the rig is elsewhere, or has no seat for them. */
export function noSeatFor(ctx: WastesContext, w: WastesWorld, job: Job): string | null {
  const escort = escortOf(job);
  if (!escort) return null;
  return needsRig(w) ?? (seatFree(ctx, w) ? null : `Make room in the rig for ${escort.name}.`);
}

/** Whether a job is under way or over for good. */
export const jobTaken = (ctx: WastesContext, w: WastesWorld, job: Job): boolean =>
  core.standing(jobRules(ctx), w, job) !== undefined;

/** Why a job can't be taken now, or null. */
export const cannotTake = (ctx: WastesContext, w: WastesWorld, job: Job): string | null =>
  core.cannotAccept(jobRules(ctx), w, job) ?? noSeatFor(ctx, w, job);

/** The jobs to finish before this one can be taken; a beaten boss's counts as finished. */
export const unmetJobs = (ctx: WastesContext, w: WastesWorld, job: Job): Job[] =>
  core.unmetPrerequisites(jobRules(ctx), w, job);

/** The crew level a job still waits for, or null. */
export const levelNeeded = (w: WastesWorld, job: Job): number | null =>
  crewLevel(w) < job.prerequisites.minLevel ? job.prerequisites.minLevel : null;
