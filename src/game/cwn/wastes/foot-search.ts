// A party on foot searching a hex for scrap (rules-adaptation.md, Searching on foot; CWN 2.3.0).
import type { Operator, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { failedBy, scavengeFind } from '../../../rules/cwn/camp.ts';
import { hexKey } from '../../../rules/hex.ts';
import type { Rng } from '../../../rules/rng.ts';
import { canWork, jobBonus, jobCheck, jobDifficulty } from './camp-checks.ts';
import { passSteps } from './infection.ts';
import { meet, pickEncounter } from './meetings.ts';
import { gain, party } from './party.ts';
import { busy, siteHere } from './sites.ts';
import { DAY_SPENT } from './travel.ts';
import { addLog, type WastesContext } from './world.ts';

const here = (w: WastesWorld): string => `${w.map}:${hexKey(w.position)}`;

/** Whether the party has searched this hex today. */
export const searchedHere = (w: WastesWorld): boolean =>
  w.searched?.day === w.day && w.searched.hexes.includes(here(w));

/** The party's best searcher on their feet, by Wis/Survive; the first of equals. */
function searcher(ctx: WastesContext, w: WastesWorld): Operator | null {
  const fit = party(w).filter(canWork);
  return fit.reduce<Operator | null>(
    (best, o) =>
      best && jobBonus(ctx, best, 'scavenge') >= jobBonus(ctx, o, 'scavenge') ? best : o,
    null,
  );
}

/** Why the party can't search here for scrap now, or null. */
export function searchProblem(ctx: WastesContext, w: WastesWorld): string | null {
  const why = busy(w);
  if (why) return why;
  if (!w.away) return 'only a party on foot searches for scrap';
  if (w.away.ride) return 'the party is in a vehicle: drive it to the rig, or leave it';
  if (searchedHere(w)) return 'the party searched this hex today';
  if (w.steps + ctx.content.camp.searchSteps > ctx.content.travel.stepsPerDay) return DAY_SPENT;
  return searcher(ctx, w) ? null : 'no one in the party is on their feet';
}

/** A search: scrap for the party on a success, and foes if it fails badly off a site. */
export function searchForScrap(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  const why = searchProblem(ctx, w);
  if (why) return why;
  const { away } = w;
  const key = here(w);
  const hexes = w.searched?.day === w.day ? w.searched.hexes : [];
  w.searched = { day: w.day, hexes: [...hexes, key] };
  passSteps(ctx, w, ctx.content.camp.searchSteps);
  if (w.over || w.away !== away) return null;
  // The hours searching can kill the one who would have searched.
  const o = searcher(ctx, w);
  if (!o) {
    addLog(w, 'No one in the party is left on their feet to search.');
    return null;
  }
  const dc = jobDifficulty(ctx, w);
  const score = jobCheck(ctx, o, 'scavenge', rng);
  const { scrap } = scavengeFind(rng, score, dc, ctx.content.camp);
  const at = `${o.name} searches the hex for scrap (${score} vs ${dc})`;
  if (scrap > 0) {
    gain(w, 'scrap', scrap);
    addLog(w, `${at}: ${scrap} scrap.`);
  } else if (!siteHere(ctx, w) && failedBy(score, dc) >= ctx.content.camp.failBy) {
    addLog(w, `${at} and draws attention.`);
    meet(ctx, w, pickEncounter(ctx, w, rng), false, rng);
  } else addLog(w, `${at}: nothing worth taking.`);
  return null;
}
