import type { Job, JobReward, WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { placeOf } from '../../../../src/game/cwn/jobs/content.ts';
import { newWastesWorld, type WastesContext } from '../../../../src/game/cwn/wastes/world.ts';
import { createRng } from '../../../../src/rules/rng.ts';
import { ctx, operator } from '../wastes/helpers.ts';

export const rng = () => createRng('jobs');

export const crew = (c: WastesContext = ctx) =>
  newWastesWorld(c, [operator('a', { cash: 0 }), operator('b', { cash: 0 })], rng());

/** Parks the rig at a settlement or a crawl site, by its id. */
export function at(w: WastesWorld, id: string): WastesWorld {
  const { map, site } = placeOf(ctx.content, id);
  w.map = map.id;
  w.position = { col: site.col, row: site.row };
  return w;
}

/** Marks jobs paid, so those that wait on them are open. */
export function done(w: WastesWorld, ...ids: string[]): WastesWorld {
  for (const id of ids) w.quests[id] = { status: 'done', step: 1, acceptedDay: 1 };
  return w;
}

const PAY: JobReward = { bullets: 10, scrap: 5, credits: 0, xp: 0 };

/** The shipped jobs with one more, offered at Gate Nine unless told otherwise. */
export function withJob(
  job: Partial<Omit<Job, 'reward'>> & { reward?: Partial<JobReward> },
): WastesContext {
  const made: Job = {
    id: 'odd-job',
    name: 'Odd job',
    giver: 'imani-cole',
    summary: 'x',
    prerequisites: { quests: [], minLevel: 1 },
    objectives: [{ kind: 'kill', rung: 'razor', text: 'Beat her.' }],
    completion: 'All paid up.',
    ...job,
    reward: { ...PAY, ...job.reward },
  };
  return { ...ctx, jobs: { ...ctx.jobs, jobs: [...ctx.jobs.jobs, made] } };
}
