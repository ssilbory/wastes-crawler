// The fights of a split crew (docs/rules-adaptation.md, Chrome Wastes: Rig nights): the party's comes
// first and the rig's after it; a beaten party is brought back to the rig, and a beaten rig robbed.
import type { Away, Encounter, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import type { Rng } from '../../../rules/rng.ts';
import { passDay } from './day.ts';
import { guardsFight } from './guard-fight.ts';
import { playFromRig } from './losses.ts';
import { rigCrew, rigGuards, rigManned } from './party.ts';
import { rob } from './rig-night.ts';
import { addLog, type WastesContext } from './world.ts';

/** The fight at the rig comes up once the party has none, for an operator there; true if it did. */
function fightAtRig(w: WastesWorld): boolean {
  const { away } = w;
  if (w.over || w.encounter || !away?.rigEncounter || rigCrew(w).length === 0) return false;
  w.encounter = away.rigEncounter;
  away.rigEncounter = null;
  addLog(w, 'Those who stayed with the rig face the foes there.');
  return true;
}

function lost(w: WastesWorld): void {
  w.over = true;
  addLog(w, 'The crew is lost in the wastes.');
}

/**
 * A fight lost. Together, or with no one at the rig to help, that ends the game, unless some of the
 * crew got away in a vehicle and come back for the rest (Kept vehicles). A party beaten away from
 * the rig waits for those at the rig to bring it in; a rig whose defenders are beaten is robbed.
 */
export function beaten(
  ctx: WastesContext,
  w: WastesWorld,
  /** The split as the fight began. */
  away: Away | null,
  foot: boolean,
  /** Whether a hired guard was there as it began. */
  guarded: boolean,
  /** Whether some of the crew got away from the fight in a vehicle. */
  gotAway = false,
): void {
  // With the whole crew dead the game is already over, and with the party dead play has moved on.
  if (w.over || w.away !== away) return;
  if (away && !foot) rob(ctx, w, away, guarded);
  else if (away && rigManned(w)) {
    away.beaten = true;
    addLog(w, 'The party is beaten, and its survivors wait for those at the rig.');
  } else if (gotAway) addLog(w, 'The fight is lost; those who got away come back for the rest.');
  else lost(w);
}

/**
 * The last operator at a parked rig has fallen to foes still there: any guards left fight on alone
 * (nextFight), and with none the rig is robbed.
 */
export function defendersFell(ctx: WastesContext, w: WastesWorld, enc: Encounter): void {
  const away = w.away as Away;
  w.encounter = null;
  if (rigGuards(w).length > 0) away.rigEncounter = enc;
  else rob(ctx, w, away, enc.guarded);
}

/**
 * What a split crew has waiting once no encounter stands: the fight at the rig, which guards alone
 * fight by themselves, or its robbery if no one is left there; then the day it takes those there to
 * bring a beaten party in, if any can.
 */
export function nextFight(ctx: WastesContext, w: WastesWorld, rng: Rng): void {
  if (fightAtRig(w)) return;
  const { away } = w;
  if (w.over || w.encounter || !away) return;
  if (away.rigEncounter && rigGuards(w).length > 0) guardsFight(ctx, w, away, rng);
  // Those who would have faced them turned, or left unpaid, first.
  else if (away.rigEncounter) {
    away.rigEncounter = null;
    rob(ctx, w, away);
  }
  if (!away.beaten) return;
  const guarded = rigGuards(w).length > 0;
  if (rigManned(w)) {
    addLog(w, 'Those at the rig spend the day bringing the beaten party in.');
    passDay(ctx, w, rng, { rest: false });
  }
  if (w.over || w.away !== away) return;
  // Guards who leave unpaid that morning have brought the party in by then.
  if (rigCrew(w).length === 0 && !guarded) lost(w);
  else playFromRig(w, away);
}

/** Waits out days where the crew is; a fight left waiting at a parked rig comes after them. */
export function passDays(ctx: WastesContext, w: WastesWorld, rng: Rng, days: number): void {
  const { away } = w;
  for (let i = 0; i < days && w.away === away; i++) passDay(ctx, w, rng);
  nextFight(ctx, w, rng);
}
