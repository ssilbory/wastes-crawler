// Chrome Wastes jobs in words and on the map (docs/rules-adaptation.md, Chrome Wastes: Jobs): what
// one pays, how far along it is, and where each job under way leads.
import type { Job, WastesWorld } from '../data/schemas/cwn/index.ts';
import { heldAt, jobOf, payerOf, stepOf } from '../game/cwn/jobs/content.ts';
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
