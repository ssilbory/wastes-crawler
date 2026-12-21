// Passengers lost on the way (docs/rules-adaptation.md, Chrome Wastes: Passengers, Hired guards):
// put off the rig, killed in a fight, or, for a guard, run from one the crew lost. Losing an escort
// ends their job for good, and losing a captive their rescue.
import type { Passenger, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import type { Rng } from '../../../rules/rng.ts';
import { gotAway, hired } from '../combat/harm.ts';
import type { Battle } from '../combat/types.ts';
import { loseEscort } from '../jobs/progress.ts';
import { tendDying } from './aftermath.ts';
import { shedFuel } from './fuel.ts';
import { takeFreed } from './captives.ts';
import { dismissGuard } from './guards.ts';
import { needsRig } from './party.ts';
import { removePassenger, seatFree } from './passengers.ts';
import { busy } from './sites.ts';
import { addLog, type WastesContext } from './world.ts';

/** Puts a passenger off the rig where it stands, or dismisses a guard, wherever they are. */
export function putOff(ctx: WastesContext, w: WastesWorld, id: string): string | null {
  const p = w.passengers.find((x) => x.id === id);
  if (p?.kind === 'guard') {
    const why = dismissGuard(w, id);
    if (!why) shedFuel(ctx, w);
    return why;
  }
  const why = busy(w) ?? needsRig(w);
  if (why) return why;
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
  addLog(w, `${p.name} is dead${p.kind === 'captive' ? ', and the rescue is lost' : ''}.`);
}

/**
 * Brings a fight's passengers back as the crew comes back (bringBackCrew), after them. A guard who
 * ran comes back too, unless the crew lost; a guard keeps the Strain taken and the day's uses.
 */
export function bringBackPassengers(ctx: WastesContext, w: WastesWorld, b: Battle, rng: Rng): void {
  if (w.over) return;
  // A guard who got away with the crew is no deserter.
  const lost = b.winner === 'enemy' && !b.escaped && !gotAway(b);
  // Guards gone with a party that died are out of the crew's reach.
  const fought = b.combatants.filter(
    (c) => (c.kind === 'passenger' || hired(c)) && w.passengers.some((p) => p.id === c.id),
  );
  tendDying(w, b, fought, rng);
  for (const p of w.passengers) {
    const c = fought.find((x) => x.id === p.id);
    // A party on foot fights without them; they're in every fight at the rig.
    if (!c) continue;
    if (c.status === 'dead') killed(ctx, w, p);
    else if (p.kind === 'guard' && c.status === 'fled' && lost) {
      removePassenger(w, p.id);
      addLog(w, `${p.name} ran, and doesn’t come back.`);
    } else p.hp = c.status === 'up' || c.status === 'fled' ? c.hp : 1;
    if (p.kind !== 'guard') continue;
    p.strain += (c.strain as NonNullable<typeof c.strain>).taken;
    if (Object.keys(c.dayUses).length > 0) p.dayUses = { ...c.dayUses };
  }
}
