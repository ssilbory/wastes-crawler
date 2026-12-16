// Passengers lost on the way (docs/rules-adaptation.md, Chrome Wastes: Passengers): put off the
// rig, or killed in a fight. Either ends an escort's job for good, and a captive's rescue.
import type { Passenger, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import type { Rng } from '../../../rules/rng.ts';
import type { Battle } from '../combat/types.ts';
import { loseEscort } from '../jobs/progress.ts';
import { tendDying } from './aftermath.ts';
import { takeFreed } from './captives.ts';
import { needsRig } from './party.ts';
import { removePassenger, seatFree } from './passengers.ts';
import { busy } from './sites.ts';
import { addLog, type WastesContext } from './world.ts';

/** Puts a passenger off the rig where it stands. */
export function putOff(ctx: WastesContext, w: WastesWorld, id: string): string | null {
  const why = busy(w) ?? needsRig(w);
  if (why) return why;
  const p = w.passengers.find((x) => x.id === id);
  if (!p) return 'no one by that name is aboard';
  if (p.kind === 'escort') loseEscort(ctx, w, p.source, `${p.name} was put off the rig.`);
  else {
    removePassenger(w, id);
    addLog(w, `The crew leaves ${p.name} behind.`);
  }
  return null;
}

/** Puts a passenger off so the freed captive waiting can have their seat, if that frees one. */
export function makeRoom(ctx: WastesContext, w: WastesWorld, rng: Rng, id: string): string | null {
  const why = putOff(ctx, w, id);
  if (why) return why;
  // Seats lost with lapsed upkeep leave the rig over full, so one gone may not be enough.
  return seatFree(ctx, w) ? takeFreed(ctx, w, rng) : null;
}

function killed(ctx: WastesContext, w: WastesWorld, p: Passenger): void {
  if (p.kind === 'escort') {
    loseEscort(ctx, w, p.source, `${p.name} is dead.`);
    return;
  }
  removePassenger(w, p.id);
  addLog(w, `${p.name} is dead, and the rescue is lost.`);
}

/** Brings a fight's passengers back as the crew comes back (bringBackCrew), after them. */
export function bringBackPassengers(ctx: WastesContext, w: WastesWorld, b: Battle, rng: Rng): void {
  if (w.over) return;
  const fought = b.combatants.filter((c) => c.kind === 'passenger');
  tendDying(w, b, fought, rng);
  for (const p of w.passengers) {
    const c = fought.find((x) => x.id === p.id);
    // A party on foot fights without them; they're in every fight at the rig.
    if (!c) continue;
    if (c.status === 'dead') killed(ctx, w, p);
    else p.hp = c.status === 'up' || c.status === 'fled' ? c.hp : 1;
  }
}
