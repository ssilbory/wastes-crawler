// A roster operator joining a Chrome Wastes game under way (Sam's calls, docs/rules-adaptation.md,
// Chrome Wastes: Joining a game), taking the levels they join at as usual (vendor/cwn-srd/ 2.7.1).
import type { Operator, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { FAST_XP } from '../../../rules/cwn/advancement.ts';
import type { Rng } from '../../../rules/rng.ts';
import { gainXp } from '../advance.ts';
import { seatFree } from './passengers.ts';
import { busy, siteHere } from './sites.ts';
import { needsRig } from './party.ts';
import { addLog, rigStats, type WastesContext } from './world.ts';
import { crewTracks, poolBullets } from './crew-tracks.ts';

/** The crew's average level, rounded down, less one; never below 1 or the operator's own level. */
export function joinLevel(w: WastesWorld, o: Operator): number {
  const average = w.crew.reduce((sum, x) => sum + x.level, 0) / w.crew.length;
  return Math.max(1, Math.floor(average) - 1, o.level);
}

/** Why this operator can't join the crew now, or null. */
export function joinProblem(ctx: WastesContext, w: WastesWorld, o: Operator): string | null {
  const why = busy(w) ?? needsRig(w);
  if (why) return why;
  const here = siteHere(ctx, w);
  if (!here || here.kind === 'crawl') return 'operators join at a settlement or a gate';
  if (w.crew.some((x) => x.id === o.id)) return `${o.name} is already in the crew`;
  if (w.enlisted.includes(o.id)) return `${o.name} has already been in this crew`;
  if (o.magic && !w.magic) return `${o.name} needs a game with magic on`;
  if (seatFree(ctx, w)) return null;
  return `the rig carries ${rigStats(ctx, w).crew}${w.passengers.length > 0 ? ', passengers included' : ''}`;
}

/**
 * Takes the world's own copy of a roster operator into the crew, for free. Their bullets join
 * the rig's pool and their cyber is first due as a starting operator's, from today; living is
 * charged for them with the rest of the crew when it next comes due.
 */
export function joinCrew(ctx: WastesContext, w: WastesWorld, o: Operator, rng: Rng): string | null {
  const why = joinProblem(ctx, w, o);
  if (why) return why;
  const level = joinLevel(w, o);
  const levelled =
    level > o.level
      ? gainXp(ctx.data, ctx.rules, o, (FAST_XP[level - 1] as number) - o.xp, rng)
      : o;
  const { operator, bullets } = poolBullets(structuredClone(levelled));
  w.enlisted = [...w.enlisted, operator.id];
  w.crew = [...w.crew, operator];
  w.stash.bullets += bullets;
  const tracks = crewTracks(ctx, [operator], w.day);
  Object.assign(w.access, tracks.access);
  Object.assign(w.effort, tracks.effort);
  Object.assign(w.summonEffort, tracks.summonEffort);
  Object.assign(w.cyberCare, tracks.cyberCare);
  addLog(
    w,
    level > o.level ? `${o.name} joins the crew at level ${level}.` : `${o.name} joins the crew.`,
  );
  return null;
}
