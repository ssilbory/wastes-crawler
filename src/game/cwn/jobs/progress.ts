// Jobs under way (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Jobs), on the quest engine
// both games share. Kill, clear, escort, and deliver steps are read from the world, so a boss beaten
// before its job was taken counts; a fetch ends only when what it sends for is handed over.
import type {
  Job,
  JobObjective,
  LadderRung,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import type { QuestState } from '../../../data/schemas/index.ts';
import type { Rng } from '../../../rules/rng.ts';
import { advance, fail, type QuestHost } from '../../quests/core.ts';
import { award, revealed } from '../crawl/ladder.ts';
import { bringHome, captiveOf, homeOf } from '../wastes/captives.ts';
import { addPassenger, passengerFor, removePassenger } from '../wastes/passengers.ts';
import { findRung } from '../wastes/setting.ts';
import { gain, pack, packs, present } from '../wastes/party.ts';
import { addLog, type WastesContext } from '../wastes/world.ts';
import { chart, heldAt, jobOf, payerOf, placeOf, stepOf, type JobPlace } from './content.ts';
import { nextLines } from './next.ts';
import { escortOf, jobRules, met, noSeatFor } from './open.ts';

type Pay = (w: WastesWorld, job: Job) => void;

/** For what never pays: looking at a job, dropping one, or a datafile whose price is its pay. */
export const noPay: Pay = () => {};

/** Takes one thing carried for a job from the crew, or everything for it. */
function unload(w: WastesWorld, job: string, item?: string): void {
  for (const p of packs(w))
    p.cargo = p.cargo.filter((c) => c.job !== job || (item !== undefined && c.item !== item));
}

/** Lets a job's escort out of the rig, if they are aboard. */
function letOut(w: WastesWorld, job: string): void {
  const p = passengerFor(w, 'escort', job);
  if (p) removePassenger(w, p.id);
}

/** Pays a job and closes it, and says in the log who to see about each job it opened. */
export function settleJob(ctx: WastesContext, w: WastesWorld, job: Job, pay: Pay): void {
  (w.quests[job.id] as QuestState).status = 'done';
  pay(w, job);
  addLog(w, `${job.name}: ${job.completion}`);
  for (const line of nextLines(ctx, w, job)) addLog(w, line);
}

/** How this game runs its jobs; `pay` hands over one's reward. */
export const jobHost = (ctx: WastesContext, pay: Pay): QuestHost<WastesWorld, Job> => ({
  ...jobRules(ctx),
  note: addLog,
  settle: (w, job) => {
    // A last fetch is handed to the payer in person, who pays then and there.
    if (!job.reward.atOnce && job.objectives.at(-1)?.kind !== 'fetch') return false;
    settleJob(ctx, w, job, pay);
    return true;
  },
  payAt: (job) => {
    const payer = payerOf(ctx.jobs, job);
    return `${payer.name} in ${placeOf(ctx.content, payer.site).site.name}`;
  },
  stepBegun: () => {},
  cleanUp: (w, job) => {
    unload(w, job.id);
    letOut(w, job.id);
  },
  carries: (job) => job.objectives.flatMap((o) => (o.kind === 'deliver' ? [o.item] : [])),
  prepare: (w, job) => {
    const full = noSeatFor(ctx, w, job);
    if (full) return full;
    const escort = escortOf(job);
    if (escort)
      addPassenger(ctx, w, {
        kind: 'escort',
        source: job.id,
        name: escort.name,
        npc: escort.npc,
      });
    for (const o of job.objectives)
      if (o.kind === 'deliver') pack(w).cargo.push({ job: job.id, item: o.item });
    return null;
  },
});

/** Pays a job's bullets and scrap to the group there, its credits to their lead, and its experience. */
export function payJob(ctx: WastesContext, rng: Rng): Pay {
  return (w, job) => {
    const { bullets, scrap, credits, xp } = job.reward;
    gain(w, 'bullets', bullets);
    gain(w, 'scrap', scrap);
    const lead = present(w)[0];
    w.crew = w.crew.map((o) => (o === lead ? { ...o, cash: o.cash + credits } : o));
    const parts = [`${bullets} bullets`, `${scrap} scrap`];
    if (credits > 0) parts.push(`$${credits} in credits`);
    addLog(w, `${payerOf(ctx.jobs, job).name} pays for ${job.name}: ${parts.join(', ')}.`);
    if (xp > 0) award(ctx, w, xp, rng, job.name);
  };
}

/** Where a step is done: a settlement's id, or a crawl site's. */
function siteOf(ctx: WastesContext, o: JobObjective): string {
  if (o.kind === 'kill') return (findRung(ctx, o.rung) as LadderRung).site;
  return o.kind === 'deliver' || o.kind === 'escort' ? o.to : o.site;
}

/** A place by its id, or null while the ladder hides it. */
function shown(ctx: WastesContext, w: WastesWorld, id: string): JobPlace | null {
  const place = placeOf(ctx.content, id);
  return revealed(w, place.site) ? place : null;
}

/** Where a job under way sends the crew now, or null: not a site the ladder still hides. */
export function jobPlace(ctx: WastesContext, w: WastesWorld, id: string): JobPlace | null {
  const status = w.quests[id]?.status;
  if (status !== 'active' && status !== 'ready') return null;
  const o = stepOf(ctx.jobs, w, id);
  const back = !o || (o.kind === 'fetch' && packs(w).some((p) => heldAt(p, id, o) >= 0));
  return shown(ctx, w, back ? payerOf(ctx.jobs, jobOf(ctx.jobs, id)).site : siteOf(ctx, o));
}

/** Fails the job of an escort dead or put off, which can't be taken again. */
export function loseEscort(ctx: WastesContext, w: WastesWorld, job: string, why: string): void {
  fail(jobHost(ctx, noPay), w, job, why);
  (w.quests[job] as QuestState).lost = true;
}

/** Drops the jobs in a loaded save that the content no longer has, with what they carried. */
export function dropLostJobs(ctx: WastesContext, w: WastesWorld): void {
  const real = new Set(ctx.jobs.jobs.map((j) => j.id));
  const lost = Object.keys(w.quests).filter((id) => !real.has(id));
  w.quests = Object.fromEntries(Object.entries(w.quests).filter(([id]) => real.has(id)));
  for (const id of lost) {
    unload(w, id);
    letOut(w, id);
    addLog(w, 'A job no one has work for any more is dropped.');
  }
}

/** Charts where each job under way sends the crew, where its step is done, and captives' homes. */
export function showTargets(ctx: WastesContext, w: WastesWorld): void {
  for (const p of w.passengers)
    if (p.kind === 'captive') chart(w, homeOf(ctx, captiveOf(ctx, p.source)));
  for (const id of Object.keys(w.quests)) {
    const o = stepOf(ctx.jobs, w, id);
    for (const place of [jobPlace(ctx, w, id), o ? shown(ctx, w, siteOf(ctx, o)) : null]) {
      if (place) chart(w, place);
    }
  }
}

/** Moves every job on past the steps the world shows done, and lets out captives who are home. */
export function syncJobs(ctx: WastesContext, w: WastesWorld, rng: Rng): void {
  const host = jobHost(ctx, payJob(ctx, rng));
  for (const id of Object.keys(w.quests))
    for (let o = stepOf(ctx.jobs, w, id); o && met(ctx, w, id, o); o = stepOf(ctx.jobs, w, id)) {
      if (o.kind === 'deliver') unload(w, id, o.item);
      if (o.kind === 'escort') letOut(w, id);
      advance(host, w, id);
    }
  bringHome(ctx, w, rng);
  showTargets(ctx, w);
}

/** The first cache or safe opened in a site holds what jobs under way send for there. */
export function findJobItems(ctx: WastesContext, w: WastesWorld, site: string): void {
  for (const id of Object.keys(w.quests)) {
    const o = stepOf(ctx.jobs, w, id);
    if (o?.kind !== 'fetch' || o.site !== site || o.item === null) continue;
    if (packs(w).some((p) => heldAt(p, id, o) >= 0)) continue;
    pack(w).cargo.push({ job: id, item: o.item });
    addLog(w, `The crew finds ${o.item}.`);
  }
  showTargets(ctx, w);
}

/** A datafile sold for credits to the payer who sent for it finishes the job: the price is the pay. */
export function fileSold(
  ctx: WastesContext,
  w: WastesWorld,
  source: string,
  buyer: string | undefined,
): void {
  for (const id of Object.keys(w.quests)) {
    const o = stepOf(ctx.jobs, w, id);
    const job = jobOf(ctx.jobs, id);
    if (o?.kind !== 'fetch' || o.item !== null || o.site !== source || !job.reward.fileValue)
      continue;
    if (payerOf(ctx.jobs, job).site === buyer) advance(jobHost(ctx, noPay), w, id);
  }
}
