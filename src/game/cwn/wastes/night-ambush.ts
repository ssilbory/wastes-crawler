// Foes coming at the camp in the night (Sam's calls, docs/rules-adaptation.md, Chrome Wastes:
// Camp): the hex's encounter check once a night off a site, and the watch's Wis/Notice against
// the foes' Dex/Sneak (vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 2.3.4, 2.4.2.2).
import type { CampPlan, WastesEncounter, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { cwnPcWinsOpposed } from '../../../rules/cwn/core.ts';
import { rollDice } from '../../../rules/dice.ts';
import type { Rng } from '../../../rules/rng.ts';
import { canWork, jobCheck } from './camp-checks.ts';
import { foeSkill, rollEncounter } from './meetings.ts';
import { viewOf } from './map.ts';
import { party } from './party.ts';
import { siteHere } from './sites.ts';
import type { WastesContext } from './world.ts';

export interface Ambush {
  entry: number;
  seen: 'spotted' | 'surprised';
}

/** Mindless creatures wander past a sleeping camp rather than stalk it. */
const mindless = (ctx: WastesContext, e: WastesEncounter): boolean =>
  e.kind === 'creature' && ctx.content.creatures.some((c) => c.id === e.id && c.mindless);

const twoDice = (rng: Rng): number => rollDice(rng, 2, 6).reduce((a, b) => a + b, 0);

/** 1.6.1 Alert: an operator who can't be surprised wakes the crew. */
const alert = (w: WastesWorld): boolean =>
  party(w).some((o) => canWork(o) && o.foci.some((f) => f.id === 'alert'));

/**
 * Whether any watcher's Wis/Notice, or a guard's 2d6 + skill bonus (2.3.2), beats the foes' one
 * 2d6 + skill modifier roll; the crew wins ties (2.3.4).
 */
function watchSpots(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  plan: CampPlan,
  e: WastesEncounter,
  guards: readonly number[],
): boolean {
  const watchers = party(w).filter((o) => plan[o.id] === 'watch' && canWork(o));
  if (watchers.length + guards.length === 0) return false;
  const sneak =
    e.kind === 'machine' ? ctx.content.camp.machineSneak : twoDice(rng) + foeSkill(ctx, e);
  return (
    watchers.some((o) => cwnPcWinsOpposed(jobCheck(ctx, o, 'watch', rng), sneak)) ||
    guards.some((skill) => cwnPcWinsOpposed(twoDice(rng) + skill, sneak))
  );
}

/** Tonight's ambush, if any: no one comes at a gate, settlement, or crawl site. */
export function nightAmbush(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  plan: CampPlan,
  /** The skill bonuses of guards on watch. */
  guards: readonly number[] = [],
): Ambush | null {
  if (siteHere(ctx, w)) return null;
  const entry = rollEncounter(ctx, w, w.position, rng);
  if (entry < 0) return null;
  const e = viewOf(ctx.content, w.map).map.encounters[entry] as WastesEncounter;
  if (mindless(ctx, e)) return null;
  const seen = alert(w) || watchSpots(ctx, w, rng, plan, e, guards) ? 'spotted' : 'surprised';
  return { entry, seen };
}
