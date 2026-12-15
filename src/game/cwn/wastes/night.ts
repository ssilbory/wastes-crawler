// A night at camp (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Camp): with a plan, foes
// may come at the camp (night-ambush.ts), else the crew works its jobs (night-jobs.ts); then the
// day passes, with rest (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 2.5.2, 2.5.3) unless the
// night is lost. Without a plan, everyone sleeps and nothing comes.
import type { CampPlan, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import type { Rng } from '../../../rules/rng.ts';
import { sanitizePlan } from './camp-plan.ts';
import { blocked, lostRest, passDay } from './day.ts';
import { meet } from './encounters.ts';
import { nightAmbush } from './night-ambush.ts';
import { nightJobs } from './night-jobs.ts';
import { addLog, type WastesContext } from './world.ts';

/** Spends the night at the rig; why it can't, if it can't. */
export function spendNight(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  plan: CampPlan | null,
): string | null {
  const stop = blocked(w);
  if (stop) return stop;
  const lost = lostRest(w);
  const jobs = plan && sanitizePlan(ctx, w, plan);
  const ambush = jobs && nightAmbush(ctx, w, rng, jobs);
  const work = jobs && !ambush ? nightJobs(ctx, w, rng, jobs) : null;
  passDay(ctx, w, rng, { rest: lost === null && !ambush, rigWork: work?.rigWork });
  if (w.over) return null;
  if (ambush) {
    addLog(w, `Day ${w.day}. Foes come in the night, and no one rests.`);
    meet(ctx, w, ambush.entry, false, rng, ambush.seen);
    return null;
  }
  addLog(w, `Day ${w.day}. The crew wakes in the rig${lost ? `, unrested: ${lost}` : ''}.`);
  if (work && work.encounter !== null) meet(ctx, w, work.encounter, false, rng);
  return null;
}
