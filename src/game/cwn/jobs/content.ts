// Looking up the authored jobs (data/content/chrome/jobs.json), and what finished ones opened.
// Content checks (src/data/jobs-check.ts) keep every giver, site, and rung real.
import type {
  Finds,
  Job,
  JobGiver,
  JobObjective,
  JobsContent,
  WastesContent,
  WastesMap,
  WastesSite,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import { hexKey } from '../../../rules/hex.ts';

export interface JobPlace {
  map: WastesMap;
  site: WastesSite;
}

export const jobOf = (jobs: JobsContent, id: string): Job =>
  jobs.jobs.find((j) => j.id === id) as Job;

export const giverOf = (jobs: JobsContent, job: Job): JobGiver =>
  jobs.givers.find((g) => g.id === job.giver) as JobGiver;

/** Who pays for a job: its payer, or else its giver. */
export const payerOf = (jobs: JobsContent, job: Job): JobGiver =>
  jobs.givers.find((g) => g.id === (job.payer ?? job.giver)) as JobGiver;

/** A settlement by its id, or a crawl site by its crawl's. */
export const placeOf = (content: WastesContent, id: string): JobPlace =>
  content.maps
    .flatMap((map) => map.sites.map((site) => ({ map, site })))
    .find((p) => p.site.id === id || p.site.crawl === id) as JobPlace;

/** The step a job under way is on, or undefined once all are done or before it is taken. */
export const stepOf = (jobs: JobsContent, w: WastesWorld, id: string): JobObjective | undefined => {
  const st = w.quests[id];
  return st?.status === 'active' ? jobOf(jobs, id).objectives[st.step] : undefined;
};

/** Where in the stash, or a party's finds, what a fetch step sends for is, or -1: among the datafiles or the cargo. */
export function heldAt(
  goods: Pick<Finds, 'paydata' | 'cargo'>,
  job: string,
  o: Extract<JobObjective, { kind: 'fetch' }>,
): number {
  return o.item === null
    ? goods.paydata.findIndex((p) => p.site === o.site)
    : goods.cargo.findIndex((c) => c.job === job && c.item === o.item);
}

/** Whether a finished job opened a codesmith at a settlement, for this game alone. */
export const codesmithOpened = (jobs: JobsContent, w: WastesWorld, site: string): boolean =>
  jobs.jobs.some(
    (j) =>
      j.reward.unlock === 'codesmith' &&
      w.quests[j.id]?.status === 'done' &&
      payerOf(jobs, j).site === site,
  );

/** Puts a place on its map for the crew, whether or not they have been there. */
export function chart(w: WastesWorld, { map, site }: JobPlace): void {
  const known = (w.explored[map.id] ??= []);
  const key = hexKey(site);
  if (!known.includes(key)) known.push(key);
}
