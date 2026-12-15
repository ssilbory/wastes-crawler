// Chrome Wastes jobs in words and on the map (docs/rules-adaptation.md, Chrome Wastes: Jobs): what
// one pays, how far along it is, and where each job under way leads.
import type { Job, JobGiver, WastesWorld } from '../data/schemas/cwn/index.ts';
import { cannotTake, jobTaken } from '../game/cwn/jobs/board.ts';
import { heldAt, jobOf, payerOf, placeOf, stepOf } from '../game/cwn/jobs/content.ts';
import { jobPlace } from '../game/cwn/jobs/progress.ts';
import type { WastesContext } from '../game/cwn/wastes/world.ts';
import { hexKey } from '../rules/hex.ts';

/** What a job pays, and when it is more than a trip back to its payer. */
export function jobPay(job: Job): string {
  const { bullets, scrap, credits, xp, fileValue, atOnce } = job.reward;
  if (fileValue) return 'the datafile’s full worth in credits';
  const parts = [
    ...(bullets > 0 ? [`${bullets} bullets`] : []),
    ...(scrap > 0 ? [`${scrap} scrap`] : []),
    ...(credits > 0 ? [`$${credits} in credits`] : []),
    ...(xp > 0 ? [`${xp} XP each`] : []),
  ];
  return `${parts.join(', ')}${atOnce ? ', paid the moment it’s done' : ''}`;
}

const unmetJobs = (ctx: WastesContext, w: WastesWorld, job: Job): Job[] =>
  job.prerequisites.quests
    .filter((id) => w.quests[id]?.status !== 'done')
    .map((id) => jobOf(ctx.jobs, id));

/** The nearest unmet job behind this one that can be taken or is under way, else one short of a level. */
function nextJob(ctx: WastesContext, w: WastesWorld, job: Job): Job {
  const queue = unmetJobs(ctx, w, job);
  // The queue grows as it is read, so nearer jobs come before those behind them.
  for (const j of queue) {
    if (jobTaken(ctx, w, j) || cannotTake(ctx, w, j) === null) return j;
    queue.push(...unmetJobs(ctx, w, j));
  }
  return queue.at(-1) as Job;
}

/** Why a job not taken yet is locked and where to go about it, or null if it isn't. */
export function lockReason(ctx: WastesContext, w: WastesWorld, job: Job): string | null {
  if (jobTaken(ctx, w, job)) return null;
  const needed = unmetJobs(ctx, w, job);
  if (needed.length === 0) return cannotTake(ctx, w, job);
  const next = nextJob(ctx, w, job);
  const named = needed.length === 1 && needed[0] === next;
  const names = needed.map((j) => j.name).join(' and ');
  const locked = `Locked until ${names} ${needed.length > 1 ? 'are' : 'is'} done.`;
  if (jobTaken(ctx, w, next)) return `${locked} ${named ? 'It’s' : `${next.name} is`} under way.`;
  if (cannotTake(ctx, w, next))
    return `${locked} ${named ? 'It' : next.name} needs a crew of level ${next.prerequisites.minLevel}.`;
  const giver = ctx.jobs.givers.find((g) => g.id === next.giver) as JobGiver;
  const { site, map } = placeOf(ctx.content, giver.site);
  const see = `${giver.name} at ${site.name}, ${map.name}.`;
  return `${locked} ${named ? 'See' : `Start with ${next.name}: see`} ${see}`;
}

/** A board's jobs with the locked ones last. */
export function lockedLast(ctx: WastesContext, w: WastesWorld, jobs: Job[]): Job[] {
  const locked = (job: Job) => lockReason(ctx, w, job) !== null;
  return [...jobs.filter((j) => !locked(j)), ...jobs.filter(locked)];
}

export interface JobNote {
  id: string;
  name: string;
  status: 'In progress' | 'Ready to deliver' | 'Done: collect the pay' | 'Completed';
  text: string;
  /** "Old Transit Hub · The City Edge (12,7)", or null once over or while the site is hidden. */
  where: string | null;
}

/** A job taken, as the journal and its giver's board tell it, or null before that or once failed. */
export function jobNote(ctx: WastesContext, w: WastesWorld, id: string): JobNote | null {
  const st = w.quests[id];
  if (!st || st.status === 'failed') return null;
  const job = jobOf(ctx.jobs, id);
  const place = jobPlace(ctx, w, id);
  const note = (status: JobNote['status'], text: string): JobNote => ({
    id,
    name: job.name,
    status,
    text,
    where: place && `${place.site.name} · ${place.map.name} (${hexKey(place.site)})`,
  });
  const o = stepOf(ctx.jobs, w, id);
  if (!o)
    return st.status === 'done'
      ? note('Completed', job.completion)
      : note('Done: collect the pay', `${payerOf(ctx.jobs, job).name} has the pay.`);
  return o.kind === 'fetch' && heldAt(w, id, o) >= 0
    ? note('Ready to deliver', o.back)
    : note('In progress', o.text);
}

/** What giving a job up costs, on the button that does it. */
export function dropWarning(w: WastesWorld, id: string): string {
  if (w.quests[id]?.status === 'ready') return 'Abandon it, and the pay it has earned';
  return w.stash.cargo.some((c) => c.job === id) ? 'Abandon it, and its cargo' : 'Abandon this job';
}

/** Every job taken and not given up: those under way first, then those done. */
export function jobJournal(ctx: WastesContext, w: WastesWorld): JobNote[] {
  const notes = Object.keys(w.quests).flatMap((id) => jobNote(ctx, w, id) ?? []);
  const over = (n: JobNote) => n.status === 'Completed';
  return [...notes.filter((n) => !over(n)), ...notes.filter(over)];
}

/** The hexes on this map jobs under way lead to, by key, with the jobs' names. */
export function jobTargets(ctx: WastesContext, w: WastesWorld): Map<string, string> {
  const out = new Map<string, string>();
  for (const id of Object.keys(w.quests)) {
    const place = jobPlace(ctx, w, id);
    if (place?.map.id !== w.map) continue;
    const key = hexKey(place.site);
    const { name } = jobOf(ctx.jobs, id);
    out.set(key, out.has(key) ? `${out.get(key)}; ${name}` : name);
  }
  return out;
}
