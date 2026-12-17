// Where the next jobs are (docs/rules-adaptation.md, Chrome Wastes: Jobs), for Leads and the map.
import type { WastesWorld } from '../data/schemas/cwn/index.ts';
import { giverOf, placeOf } from '../game/cwn/jobs/content.ts';
import { levelHint, nextJobs } from '../game/cwn/jobs/next.ts';
import type { WastesContext } from '../game/cwn/wastes/world.ts';
import { hexKey } from '../rules/hex.ts';
import { seatReason, type JobNote } from './job-view.ts';
import { courseTo, placeText } from './passenger-view.ts';

/** The jobs to take next, as Leads lists them: who gives each, and where they are. */
export const nextNotes = (ctx: WastesContext, w: WastesWorld): JobNote[] =>
  nextJobs(ctx, w).map((job) => {
    const giver = giverOf(ctx.jobs, job);
    const place = placeOf(ctx.content, giver.site);
    const seat = seatReason(ctx, w, job);
    return {
      id: job.id,
      name: job.name,
      status: 'Not taken yet',
      text: `See ${giver.name} about it.${levelHint(w, job)}${seat ? ` ${seat}` : ''}`,
      where: placeText(place),
      course: courseTo(w, place),
    };
  });

/** The settlements on this map to find those jobs in, by hex: "New work: Razor Kane". */
export function nextPlaces(ctx: WastesContext, w: WastesWorld): Map<string, string> {
  const out = new Map<string, string>();
  for (const job of nextJobs(ctx, w)) {
    const { map, site } = placeOf(ctx.content, giverOf(ctx.jobs, job).site);
    if (map.id !== w.map) continue;
    const key = hexKey(site);
    out.set(key, out.has(key) ? `${out.get(key)}; ${job.name}` : `New work: ${job.name}`);
  }
  return out;
}
