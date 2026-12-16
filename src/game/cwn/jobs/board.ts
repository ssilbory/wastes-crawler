// The jobs on offer in a settlement (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Jobs):
// taking one, handing it in to its payer, and giving it up.
import type { Job, JobGiver, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import type { Rng } from '../../../rules/rng.ts';
import * as core from '../../quests/core.ts';
import { needsRig, pack } from '../wastes/party.ts';
import { sellPaydata } from '../wastes/paydata.ts';
import { busy, siteHere } from '../wastes/sites.ts';
import type { WastesContext } from '../wastes/world.ts';
import { heldAt, jobOf, payerOf, stepOf } from './content.ts';
import { jobHost, noPay, noSeatFor, payJob, settleJob, syncJobs } from './progress.ts';

/** Who offers jobs where the rig stands. */
export function jobGiversHere(ctx: WastesContext, w: WastesWorld): JobGiver[] {
  const here = siteHere(ctx, w)?.id;
  return ctx.jobs.givers.filter((g) => g.site === here);
}

/**
 * A giver's board: their own jobs until they are paid or failed for good, another's they pay for
 * once it is under way, and any that opened a service here.
 */
export function jobBoard(ctx: WastesContext, w: WastesWorld, giver: string): Job[] {
  return ctx.jobs.jobs.filter((j) => {
    const { status, lost } = w.quests[j.id] ?? {};
    if (lost) return false;
    const pays = payerOf(ctx.jobs, j).id === giver;
    if (status === 'done') return pays && j.reward.unlock !== undefined;
    return j.giver === giver || (pays && (status === 'active' || status === 'ready'));
  });
}

/** Whether a job is under way or over for good. */
export const jobTaken = (ctx: WastesContext, w: WastesWorld, job: Job): boolean =>
  core.standing(jobHost(ctx, noPay), w, job) !== undefined;

/** Why a job can't be taken now, or null. */
export const cannotTake = (ctx: WastesContext, w: WastesWorld, job: Job): string | null =>
  core.cannotAccept(jobHost(ctx, noPay), w, job) ?? noSeatFor(ctx, w, job);

/** The jobs to finish before this one can be taken; a beaten boss's counts as finished. */
export const unmetJobs = (ctx: WastesContext, w: WastesWorld, job: Job): Job[] =>
  core.unmetPrerequisites(jobHost(ctx, noPay), w, job);

/** What stands between the crew and this person, or null. */
function unmet(ctx: WastesContext, w: WastesWorld, person: JobGiver): string | null {
  return busy(w) ?? (siteHere(ctx, w)?.id === person.site ? null : `${person.name} isn’t here`);
}

/** Takes a job; one the crew has done already goes on, or pays, at once. */
export function takeJob(ctx: WastesContext, w: WastesWorld, rng: Rng, id: string): string | null {
  const job = jobOf(ctx.jobs, id);
  const why = unmet(ctx, w, ctx.jobs.givers.find((g) => g.id === job.giver) as JobGiver);
  if (why) return why;
  const taken = core.begin(jobHost(ctx, payJob(ctx, rng)), w, job);
  if (!taken.ok) return taken.reason;
  syncJobs(ctx, w, rng);
  return null;
}

/** Why a job can't be handed in here and now, or null; a fetch only needs its goods with them. */
export function cannotHandIn(ctx: WastesContext, w: WastesWorld, id: string): string | null {
  const job = jobOf(ctx.jobs, id);
  const why = unmet(ctx, w, payerOf(ctx.jobs, job));
  if (why) return why;
  const o = stepOf(ctx.jobs, w, id);
  const due =
    w.quests[id]?.status === 'ready' || (o?.kind === 'fetch' && heldAt(pack(w), id, o) >= 0);
  if (due) return null;
  const rides = o?.kind === 'deliver' || o?.kind === 'escort';
  return (rides ? needsRig(w) : null) ?? `${job.name} isn’t finished`;
}

/** Hands a job in to its payer, with what it sent for, and collects the pay. */
export function handInJob(ctx: WastesContext, w: WastesWorld, rng: Rng, id: string): string | null {
  const why = cannotHandIn(ctx, w, id);
  if (why) return why;
  const job = jobOf(ctx.jobs, id);
  const pay = payJob(ctx, rng);
  const o = stepOf(ctx.jobs, w, id);
  if (o?.kind !== 'fetch') {
    (w.quests[id] as { status: string }).status = 'done';
    settleJob(w, job, pay);
    return null;
  }
  const goods = pack(w);
  const at = heldAt(goods, id, o);
  if (job.reward.fileValue) return sellPaydata(ctx, w, at, 'credits');
  if (o.item === null) goods.paydata = goods.paydata.filter((_, i) => i !== at);
  else goods.cargo = goods.cargo.filter((_, i) => i !== at);
  core.advance(jobHost(ctx, pay), w, id);
  syncJobs(ctx, w, rng);
  return null;
}

/** Gives a job up anywhere, its cargo and its escort with it; it can be taken again. */
export function dropJob(ctx: WastesContext, w: WastesWorld, id: string): string | null {
  const dropped = core.abandon(jobHost(ctx, noPay), w, id);
  return dropped.ok ? null : dropped.reason;
}
