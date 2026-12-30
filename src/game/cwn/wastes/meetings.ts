// Who the crew meets in the Chrome Wastes (Sam's calls, docs/rules-adaptation.md, Chrome Wastes:
// Encounters): the check on entering a hex, the map's table, and a reaction roll (CWN 5.1.0).
import type {
  Creature,
  Encounter,
  GroupCount,
  Hideout,
  WastesEncounter,
  WastesRoadLine,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import { cwnReaction } from '../../../rules/cwn/core.ts';
import { encounterCheck, weightedPick } from '../../../rules/cwn/wastes.ts';
import type { Hex } from '../../../rules/hex.ts';
import type { Rng } from '../../../rules/rng.ts';
import { findHideout } from '../crawl/hideout-site.ts';
import { operatorSheet } from '../sheet.ts';
import { groupKeys, groupText, rollGroup } from './groups.ts';
import { hideoutState, vehicleLeft } from './hideouts.ts';
import { noteMet } from './known-foes.ts';
import { viewOf } from './map.ts';
import { present } from './party.ts';
import { addLog, type WastesContext } from './world.ts';

export { foeName, groupSize } from './groups.ts';

/** A foe driver's skill: an SRD NPC's, or a creature's line's (8g). */
export const foeSkill = (ctx: WastesContext, e: { id: string }): number =>
  ctx.data.npcs.find((n) => n.id === e.id)?.skill ??
  (ctx.content.creatures.find((c) => c.id === e.id) as Creature).line.skill;

/** The lines of foes the map's encounters draw on. */
export const tableOf = (ctx: WastesContext, w: WastesWorld) =>
  viewOf(ctx.content, w.map).map.encounters;

/** The camp a vehicle raid drove into, or null for a meeting on the road. */
export const raidedCamp = (ctx: WastesContext, enc: Pick<Encounter, 'raid'>): Hideout | null =>
  enc.raid ? (findHideout(ctx, enc.raid)?.hideout ?? null) : null;

/**
 * The line of foes an encounter is: the table's, or for a vehicle raid the camp's defenders with
 * its vehicle as their ride, if it's still there (Vehicle raids).
 */
export function encounterLine(
  ctx: WastesContext,
  w: WastesWorld,
  enc: Pick<Encounter, 'entry' | 'raid'>,
): WastesRoadLine {
  const camp = raidedCamp(ctx, enc);
  if (!camp) return tableOf(ctx, w)[enc.entry] as WastesRoadLine;
  // Its vehicle driven off or wrecked, the camp is on foot.
  if (!vehicleLeft(hideoutState(w, camp))) return { ...camp.foes };
  return { ...camp.foes, ride: { model: camp.vehicle, fittings: [], weapons: [], crew: 1 } };
}

/** The encounter check for a hex: -1 for none, else the table line met. */
export function rollEncounter(ctx: WastesContext, w: WastesWorld, h: Hex, rng: Rng): number {
  const view = viewOf(ctx.content, w.map);
  if (!encounterCheck(rng, view.map.encounterOdds[view.danger(h)])) return -1;
  return pickLine(ctx, w, rng, (e) => e.weight);
}

/** Who comes where no check is made first: foes on foot weigh more (Mixed groups). */
export function pickEncounter(ctx: WastesContext, w: WastesWorld, rng: Rng): number {
  const { uncheckedFoot } = ctx.content.groups;
  return pickLine(ctx, w, rng, (e) => e.weight * (e.ride || e.captive ? 100 : uncheckedFoot));
}

/** A line of the map's table, by weight. */
function pickLine(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  weight: (e: WastesRoadLine) => number,
): number {
  // Mage foes and the like walk the wastes only in games with magic on.
  return weightedPick(
    rng,
    tableOf(ctx, w).map((e) => (e.magic && !w.magic ? 0 : weight(e))),
  );
}

/** Machines and mindless creatures never parley: no reaction roll. */
function mindless(ctx: WastesContext, e: WastesEncounter): boolean {
  if (e.kind === 'machine') return true;
  return e.kind === 'creature' && ctx.content.creatures.some((c) => c.id === e.id && c.mindless);
}

/** Meets a table line: how many, and whether they mean harm (machines and ambushers do). */
export function meet(
  ctx: WastesContext,
  w: WastesWorld,
  entry: number,
  scouted: boolean,
  rng: Rng,
  ambush?: 'spotted' | 'surprised',
  /** How many a drone counted, where it did. */
  seen?: GroupCount,
): void {
  const e = tableOf(ctx, w)[entry] as WastesRoadLine;
  const here = present(w);
  const n = seen ?? rollGroup(ctx, w, e, here.length, rng);
  const cha = Math.max(...here.map((o) => operatorSheet(ctx.data, ctx.rules, o).modifiers.cha));
  const reaction = ambush || mindless(ctx, e) ? null : cwnReaction(rng, cha).reaction;
  const hostile = reaction === null || reaction === 'violent' || reaction === 'hostile';
  w.encounter = { entry, ...n, hostile, scouted, caught: false, ...(ambush && { ambush }) };
  noteMet(w, groupKeys(e, n));
  const name = groupText(ctx, e, n);
  if (ambush)
    addLog(
      w,
      ambush === 'spotted'
        ? `The crew spots ${name} creeping up on the camp.`
        : `${name} hit the camp in the night.`,
    );
  else
    addLog(
      w,
      `${name}${scouted ? ', seen coming,' : ''} ${hostile ? 'move to attack' : `watch the ${w.away ? 'party' : 'rig'} pass (${reaction})`}.`,
    );
}
