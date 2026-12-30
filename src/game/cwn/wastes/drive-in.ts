// Driving into a held camp (docs/rules-adaptation.md, Vehicle raids): which camps are in reach,
// what stops the vehicles, and the hex's time and fuel before the fight (vehicle-raid.ts).
import type { Hideout, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { hexSteps } from '../../../rules/cwn/wastes.ts';
import { distance } from '../../../rules/hex.ts';
import { burnHex, driveFuel, hexShort } from './convoy-fuel.ts';
import { blocked } from './day.ts';
import {
  campName,
  comingOut,
  hideoutState,
  knownHideouts,
  rideWord,
  vehicleLeft,
} from './hideouts.ts';
import { passSteps } from './infection.ts';
import { encounterKey, noteMet } from './known-foes.ts';
import { viewOf } from './map.ts';
import { foeName } from './meetings.ts';
import { paceOf } from './pace.ts';
import { walking } from './party.ts';
import { DAY_SPENT, NO_FUEL, rigStopped } from './travel.ts';
import { addLog, type WastesContext } from './world.ts';

/** The known camps still held beside the group being played, or under a party's vehicle. */
export const campsInReach = (ctx: WastesContext, w: WastesWorld): Hideout[] =>
  knownHideouts(ctx, w).filter((h) => !hideoutState(w, h).taken && distance(w.position, h) <= 1);

/** Eighths of the day the drive onto a camp's hex takes: none when already on it. */
const stepsTo = (ctx: WastesContext, w: WastesWorld, h: Hideout): number =>
  distance(w.position, h) === 0
    ? 0
    : hexSteps(viewOf(ctx.content, w.map).danger(h) === 'road', paceOf(ctx, w));

/** What the drive onto a camp's hex takes: eighths of the day, and fuel from every vehicle in it. */
export function driveInCost(
  ctx: WastesContext,
  w: WastesWorld,
  h: Hideout,
): { steps: number; fuel: number } {
  const steps = stepsTo(ctx, w, h);
  return { steps, fuel: driveFuel(ctx, w, steps)?.need ?? 0 };
}

/**
 * Why the crew can't drive into a camp now, or null: it must be held and beside them, and the
 * rig and the kept vehicles with it, or a party's vehicle, must be able to drive the hex.
 */
export function driveInProblem(ctx: WastesContext, w: WastesWorld, id: string): string | null {
  const stop = blocked(w);
  if (stop) return stop;
  const h = campsInReach(ctx, w).find((x) => x.id === id);
  if (!h) return 'there’s no held camp beside the crew to drive into';
  if (hideoutState(w, h).defendersLeft === 0) return 'no one is left holding the camp';
  if (w.away?.ride) return 'the party is in a stolen vehicle: drive it to the rig, or leave it';
  if (walking(w)) return 'the party is on foot: raid the camp on foot, or bring a vehicle';
  const stopped = rigStopped(ctx, w);
  if (stopped) return stopped;
  const steps = stepsTo(ctx, w, h);
  if (w.steps + steps > ctx.content.travel.stepsPerDay) return DAY_SPENT;
  return hexShort(ctx, w, steps) > 0 ? NO_FUEL : null;
}

/**
 * Drives the rig, the convoy, or a party's vehicle into a held camp: the hex's time and fuel,
 * then the defenders who come out meet them in one road fight (Vehicle raids).
 */
export function driveIn(ctx: WastesContext, w: WastesWorld, id: string): string | null {
  const why = driveInProblem(ctx, w, id);
  if (why) return why;
  const h = campsInReach(ctx, w).find((x) => x.id === id) as Hideout;
  const { away } = w;
  const steps = stepsTo(ctx, w, h);
  burnHex(ctx, w, steps);
  passSteps(ctx, w, steps);
  if (w.over || w.away !== away) return null;
  const count = comingOut(ctx, w, h);
  w.encounter = { entry: 0, count, hostile: true, scouted: false, caught: true, raid: h.id };
  noteMet(w, [encounterKey(h.foes)]);
  const vehicle = rideWord(ctx, { model: h.vehicle });
  const their = vehicleLeft(hideoutState(w, h)) ? ` and their ${vehicle}` : '';
  addLog(
    w,
    `The ${w.away ? 'party' : 'rig'} drives into ${campName(h)}: ${count} × ${foeName(ctx, h.foes)}${their} come at it.`,
  );
  return null;
}

/**
 * The world once the crew has driven into a camp, for weighing its fight first (threat.ts): a copy,
 * so nothing is spent; null when the crew can't, or no fight would come of it.
 */
export function afterDriveIn(ctx: WastesContext, w: WastesWorld, id: string): WastesWorld | null {
  const copy = structuredClone(w);
  return driveIn(ctx, copy, id) === null && copy.encounter ? copy : null;
}
