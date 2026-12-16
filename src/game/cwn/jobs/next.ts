// Where to find the next job (Sam's call, docs/rules-adaptation.md, Chrome Wastes: Jobs): the one for
// the ladder's next boss, then those that finished jobs opened.
import type { Job, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { hexKey } from '../../../rules/hex.ts';
import { nextRung } from '../crawl/ladder.ts';
import type { WastesContext } from '../wastes/world.ts';
import { giverOf, placeOf } from './content.ts';
import { cannotTake, jobTaken, levelNeeded, unmetJobs } from './open.ts';

/** The nearest unmet job behind this one that can be taken or is under way, else one short of a level. */
export function nextJob(ctx: WastesContext, w: WastesWorld, job: Job): Job {
  const queue = unmetJobs(ctx, w, job);
  // The queue grows as it is read, so nearer jobs come before those behind them.
  for (const j of queue) {
    if (jobTaken(ctx, w, j) || cannotTake(ctx, w, j) === null) return j;
    queue.push(...unmetJobs(ctx, w, j));
  }
  return queue.at(-1) as Job;
}

/** The job for the ladder's next boss, or the one to start with to open it; none if it is taken. */
function ladderJob(ctx: WastesContext, w: WastesWorld): Job[] {
  const rung = nextRung(ctx, w)?.id;
  const hunt = ctx.jobs.jobs.find((j) =>
    j.objectives.some((o) => o.kind === 'kill' && o.rung === rung),
  );
  if (!hunt || jobTaken(ctx, w, hunt)) return [];
  const start = unmetJobs(ctx, w, hunt).length > 0 ? nextJob(ctx, w, hunt) : hunt;
  return jobTaken(ctx, w, start) ? [] : [start];
}

/**
 * The jobs to look for now, the ladder's first: those not taken whose earlier jobs are all done. One
 * short of a crew level or a seat counts; a side job that waited on nothing doesn't.
 */
export function nextJobs(ctx: WastesContext, w: WastesWorld): Job[] {
  const opened = ctx.jobs.jobs.filter(
    (j) =>
      j.prerequisites.quests.length > 0 &&
      !jobTaken(ctx, w, j) &&
      unmetJobs(ctx, w, j).length === 0,
  );
  return [...new Set([...ladderJob(ctx, w), ...opened])];
}

/** " It needs a crew of level 3.", or nothing once the crew is there. */
export function levelHint(w: WastesWorld, job: Job): string {
  const level = levelNeeded(w, job);
  return level === null ? '' : ` It needs a crew of level ${level}.`;
}

/** Who to see, and where, about each job a finished one opened. */
export function nextLines(ctx: WastesContext, w: WastesWorld, finished: Job): string[] {
  return nextJobs(ctx, w)
    .filter((j) => j.prerequisites.quests.includes(finished.id))
    .map((j) => {
      const giver = giverOf(ctx.jobs, j);
      const { map, site } = placeOf(ctx.content, giver.site);
      return `Next: see ${giver.name} at ${site.name}, ${map.name} (${hexKey(site)}), about ${j.name}.${levelHint(w, j)}`;
    });
}
