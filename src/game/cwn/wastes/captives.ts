// Captives freed on the road (docs/rules-adaptation.md, Chrome Wastes: Rescues): one takes a seat
// in the rig until the crew reaches their home, which pays. With no seat free they wait while the
// crew puts someone off, or sends them on their own way.
import type { Captive, WastesRoadLine, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { hexKey } from '../../../rules/hex.ts';
import type { Rng } from '../../../rules/rng.ts';
import { award } from '../crawl/ladder.ts';
import { chart, placeOf, type JobPlace } from '../jobs/content.ts';
import { needsRig, onFoot } from './party.ts';
import { addPassenger, passengerFor, removePassenger, seatFree } from './passengers.ts';
import { addLog, type WastesContext } from './world.ts';

export const captiveOf = (ctx: WastesContext, id: string): Captive =>
  ctx.content.captives.find((c) => c.id === id) as Captive;

/** What the crew calls them, as "Captured water hauler". */
export const captiveName = (c: Captive): string =>
  c.name.replace(/^an? /, '').replace(/^./, (first) => first.toUpperCase());

export const homeOf = (ctx: WastesContext, c: Captive): JobPlace =>
  placeOf(ctx.content, c.destination);

/** Who these foes hold, or null: no one the crew already has with it. */
export function heldBy(
  ctx: WastesContext,
  w: WastesWorld,
  line: Pick<WastesRoadLine, 'captive'>,
): Captive | null {
  const id = line.captive;
  if (!id || w.freedCaptive === id || passengerFor(w, 'captive', id)) return null;
  return captiveOf(ctx, id);
}

function join(ctx: WastesContext, w: WastesWorld, c: Captive): void {
  const name = captiveName(c);
  const home = homeOf(ctx, c);
  addPassenger(ctx, w, { kind: 'captive', source: c.id, name, npc: c.npc });
  chart(w, home);
  const how = onFoot(w) ? 'heads for the rig, to ride' : 'rides with the crew';
  addLog(w, `${name} is free and ${how} to ${home.site.name}.`);
}

/** Frees a captive into a seat, or to wait on one; whoever waited before goes their own way. */
export function freeCaptive(ctx: WastesContext, w: WastesWorld, c: Captive): void {
  partWithFreed(ctx, w);
  if (seatFree(ctx, w)) {
    join(ctx, w, c);
    return;
  }
  const full = `${captiveName(c)} is free, but the rig has no seat for them`;
  // A party on foot has no one to put off, so they don't wait.
  if (!onFoot(w)) w.freedCaptive = c.id;
  addLog(w, `${full}${onFoot(w) ? ': they go their own way' : ''}.`);
}

/** The freed captive waiting on a seat, or null. */
export const freedWaiting = (ctx: WastesContext, w: WastesWorld): Captive | null =>
  w.freedCaptive === null ? null : captiveOf(ctx, w.freedCaptive);

/** The waiting captive boards, once a seat is free. */
export function takeFreed(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  const c = freedWaiting(ctx, w);
  if (!c) return 'no one is waiting';
  const parked = needsRig(w);
  if (parked) return parked;
  if (!seatFree(ctx, w)) return 'the rig has no seat free';
  w.freedCaptive = null;
  join(ctx, w, c);
  bringHome(ctx, w, rng);
  return null;
}

/** The waiting captive, if there is one, goes their own way. */
export function partWithFreed(ctx: WastesContext, w: WastesWorld): void {
  const c = freedWaiting(ctx, w);
  if (!c) return;
  w.freedCaptive = null;
  addLog(w, `${captiveName(c)} thanks the crew and goes their own way.`);
}

/** Captives whose home the crew's rig stands at get out, and their people pay. */
export function bringHome(ctx: WastesContext, w: WastesWorld, rng: Rng): void {
  if (w.away) return;
  for (const p of w.passengers.filter((x) => x.kind === 'captive')) {
    const c = captiveOf(ctx, p.source);
    const { map, site } = homeOf(ctx, c);
    if (map.id !== w.map || hexKey(site) !== hexKey(w.position)) continue;
    removePassenger(w, p.id);
    w.stash.bullets += c.bullets;
    w.stash.scrap += c.scrap;
    addLog(
      w,
      `${p.name} is home safe: ${site.name} pays ${c.bullets} bullets and ${c.scrap} scrap.`,
    );
    if (c.xp > 0) award(ctx, w, c.xp, rng, `bringing ${c.name} home`);
  }
}

/** Drops captives in a loaded save that the content no longer has. */
export function dropLostCaptives(ctx: WastesContext, w: WastesWorld): void {
  const gone = (id: string) => !ctx.content.captives.some((c) => c.id === id);
  w.passengers = w.passengers.filter((p) => p.kind !== 'captive' || !gone(p.source));
  if (w.freedCaptive !== null && gone(w.freedCaptive)) w.freedCaptive = null;
}
