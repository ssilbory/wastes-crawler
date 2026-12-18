// Chrome Wastes jobs in words and on the map (docs/rules-adaptation.md, Chrome Wastes: Jobs): what
// one pays, how far along it is, and where each job under way leads.
import type { Job, WastesWorld } from '../data/schemas/cwn/index.ts';
import { giverOf, heldAt, jobOf, payerOf, placeOf, stepOf } from '../game/cwn/jobs/content.ts';
import { nextJob } from '../game/cwn/jobs/next.ts';
import { cannotTake, jobTaken, levelNeeded, noSeatFor, unmetJobs } from '../game/cwn/jobs/open.ts';
import { jobPlace } from '../game/cwn/jobs/progress.ts';
import type { WastesContext } from '../game/cwn/wastes/world.ts';
import { hexKey, type Hex } from '../rules/hex.ts';
import { courseTo, placeText } from './passenger-view.ts';
import { captiveOf, homeOf } from '../game/cwn/wastes/captives.ts';
import { packs } from '../game/cwn/wastes/party.ts';
import { passengerFor } from '../game/cwn/wastes/passengers.ts';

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

export const sentence = (s: string): string =>
  s.charAt(0).toUpperCase() + s.slice(1) + (s.endsWith('.') ? '' : '.');

/** Why a job's escort can't board now, as a sentence, or null. */
export function seatReason(ctx: WastesContext, w: WastesWorld, job: Job): string | null {
  const why = noSeatFor(ctx, w, job);
  return why && sentence(why);
}

/** Why a job not taken yet is locked and where to go about it, or null if it isn't. */
export function lockReason(ctx: WastesContext, w: WastesWorld, job: Job): string | null {
  if (jobTaken(ctx, w, job)) return null;
  const needed = unmetJobs(ctx, w, job);
  if (needed.length === 0) {
    const why = cannotTake(ctx, w, job);
    return why && sentence(why);
  }
  const next = nextJob(ctx, w, job);
  const named = needed.length === 1 && needed[0] === next;
  const names = needed.map((j) => j.name).join(' and ');
  const locked = `Locked until ${names} ${needed.length > 1 ? 'are' : 'is'} done.`;
  if (jobTaken(ctx, w, next)) return `${locked} ${named ? 'It’s' : `${next.name} is`} under way.`;
  const level = levelNeeded(w, next);
  if (level !== null)
    return `${locked} ${named ? 'It' : next.name} needs a crew of level ${level}.`;
  const seat = seatReason(ctx, w, next);
  if (seat) return `${locked} ${named ? '' : `Start with ${next.name}. `}${seat}`;
  const giver = giverOf(ctx.jobs, next);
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
  status:
    'Not taken yet' | 'In progress' | 'Ready to deliver' | 'Done: collect the pay' | 'Completed';
  text: string;
  /** "Old Transit Hub · The City Edge (12,7)", or null once over or while the site is hidden. */
  where: string | null;
  /** The hex it leads to, to set course for, or null when that isn't elsewhere on this map. */
  course: Hex | null;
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
    where: place && placeText(place),
    course: courseTo(w, place),
  });
  const o = stepOf(ctx.jobs, w, id);
  if (!o)
    return st.status === 'done'
      ? note('Completed', job.completion)
      : note('Done: collect the pay', `${payerOf(ctx.jobs, job).name} has the pay.`);
  return o.kind === 'fetch' && packs(w).some((p) => heldAt(p, id, o) >= 0)
    ? note('Ready to deliver', o.back)
    : note('In progress', o.text);
}

/** What giving a job up costs, on the button that does it. */
export function dropWarning(w: WastesWorld, id: string): string {
  if (w.quests[id]?.status === 'ready') return 'Abandon it, and the pay it has earned';
  const escort = passengerFor(w, 'escort', id);
  if (escort) return `Abandon it, and put ${escort.name} off`;
  return packs(w).some((p) => p.cargo.some((c) => c.job === id))
    ? 'Abandon it, and its cargo'
    : 'Abandon this job';
}

/** Every job taken and not given up: those under way first, then those done. */
export function jobJournal(ctx: WastesContext, w: WastesWorld): JobNote[] {
  const notes = Object.keys(w.quests).flatMap((id) => jobNote(ctx, w, id) ?? []);
  const over = (n: JobNote) => n.status === 'Completed';
  return [...notes.filter((n) => !over(n)), ...notes.filter(over)];
}

/** The hexes on this map jobs under way and captives' homes lie at, by key, with their names. */
export function jobTargets(ctx: WastesContext, w: WastesWorld): Map<string, string> {
  const out = new Map<string, string>();
  const places = [
    ...Object.keys(w.quests).map((id) => ({
      place: jobPlace(ctx, w, id),
      name: jobOf(ctx.jobs, id).name,
    })),
    ...w.passengers
      .filter((p) => p.kind === 'captive')
      .map((p) => ({ place: homeOf(ctx, captiveOf(ctx, p.source)), name: p.name })),
  ];
  for (const { place, name } of places) {
    if (place?.map.id !== w.map) continue;
    const key = hexKey(place.site);
    out.set(key, out.has(key) ? `${out.get(key)}; ${name}` : name);
  }
  return out;
}
