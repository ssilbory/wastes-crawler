// The fight with an encounter met in the Chrome Wastes (meetings.ts), and what it leaves behind
// (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Encounters).
import type { WastesRoadLine, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import type { Rng } from '../../../rules/rng.ts';
import { gotAway, hired } from '../combat/harm.ts';
import type { Battle } from '../combat/types.ts';
import { bringBackCrew } from './aftermath.ts';
import { freeCaptive, heldBy } from './captives.ts';
import { bringBackPassengers } from './parting.ts';
import { syncJobs } from '../jobs/progress.ts';
import { groupKeys } from './groups.ts';
import { noteBeaten } from './known-foes.ts';
import { onFoot, partyRides, rigCrew, rigGuards } from './party.ts';
import { raidedCamp, tableOf } from './meetings.ts';
import { beaten, defendersFell, nextFight } from './rig-fights.ts';
import { salvage, spoils } from './spoils.ts';
import { shedFuel } from './fuel.ts';
import { endVehicleRaid } from './vehicle-raid.ts';
import { addLog, type WastesContext } from './world.ts';

export { beginFight } from './begin-fight.ts';
export { haul, spoils } from './spoils.ts';

/** Drives or walks on past foes who don't mean harm. */
export function passBy(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  if (!w.encounter) return 'there is no one here';
  const { away } = w;
  if (w.encounter.hostile) return `they won’t let the ${away ? 'party' : 'rig'} pass`;
  w.encounter = null;
  addLog(
    w,
    !away ? 'The rig drives on.' : partyRides(w) ? 'The party drives on.' : 'The party walks on.',
  );
  nextFight(ctx, w, rng);
  return null;
}

/** Whether a fight lost at the parked rig killed every operator there, and left a guard. */
const guardsLeft = (w: WastesWorld, away: WastesWorld['away'], foot: boolean): boolean =>
  away !== null &&
  !foot &&
  !w.over &&
  w.away === away &&
  rigCrew(w).length === 0 &&
  rigGuards(w).length > 0;

/**
 * Brings a finished fight back to the world (aftermath.ts). Beaten foes leave bullets, scrap,
 * and fuel, and free whoever they held. A beaten crew ends the game, but a split one may go on
 * (rig-night.ts); guards left at a rig whose operators all died fight on alone (rig-fights.ts).
 * A vehicle raid settles with its camp (vehicle-raid.ts).
 */
export function endFight(ctx: WastesContext, w: WastesWorld, b: Battle, rng: Rng): void {
  const { away } = w;
  const enc = w.encounter as NonNullable<WastesWorld['encounter']>;
  const foot = onFoot(w);
  const camp = raidedCamp(ctx, enc);
  const e = tableOf(ctx, w)[enc.entry] as WastesRoadLine;
  bringBackCrew(w, b, rng);
  bringBackPassengers(ctx, w, b, rng);
  shedFuel(ctx, w);
  // A party all dead left play, and the loot, to those at the rig (losses.ts).
  const won = b.winner === 'party' && !b.escaped && !w.over && w.away === away;
  if (camp) {
    endVehicleRaid(ctx, w, b, camp, won, rng);
    // The crew is on the camp's hex now.
    if (won) syncJobs(ctx, w, rng);
  } else if (won) {
    noteBeaten(w, groupKeys(e, enc));
    spoils(ctx, w, b, e, rng, e.followers);
    salvage(ctx, w, b, rng);
    const held = heldBy(ctx, w, e);
    if (held) freeCaptive(ctx, w, held);
    // The fight may have been on their doorstep.
    syncJobs(ctx, w, rng);
  }
  if (w.encounter === enc) w.encounter = null;
  const guarded = enc.guarded === true || b.combatants.some(hired);
  if (b.winner === 'enemy' && !b.escaped) {
    if (guardsLeft(w, away, foot)) defendersFell(ctx, w, enc);
    else beaten(ctx, w, away, foot, guarded, gotAway(b));
  }
  nextFight(ctx, w, rng);
}
