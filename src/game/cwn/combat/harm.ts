// Harm in a Chrome Wastes fight: hit points lost, falling at 0 (vendor/cwn-srd/ 2.5.1, 2.5.6; the
// Frail die),
// and a vehicle wrecked with its passengers in it (2.4.8.1 destruction, 2.4.8.2 crashes). A party
// vehicle at 0 is disabled, not totaled (Sam's call), but it still throws its passengers out.
import { cwnSave } from '../../../rules/cwn/core.ts';
import { rollMajorInjury } from '../../../rules/cwn/injury.ts';
import { crashOutcome, wreckDamage } from '../../../rules/cwn/vehicles.ts';
import type { Rng } from '../../../rules/rng.ts';
import { biostabilize } from './gear-actions.ts';
import { freeSpot, leaveSpot } from './spots.ts';
import type { Battle, Combatant, Side } from './types.ts';

export const isUp = (c: Combatant) => c.status === 'up';

/** Whether some of the crew got away in a vehicle that left the fight, not just ran (Kept vehicles). */
export const gotAway = (b: Battle): boolean => b.droveAway === true;

/** An NPC fighting for the crew: the game plays them, not the player (Sam's call). */
export const hired = (c: Combatant) => c.side === 'party' && c.kind === 'npc';

/** Creatures save; machines don't. */
export const living = (c: Combatant) =>
  c.kind === 'npc' || c.kind === 'operator' || c.kind === 'passenger';

/**
 * Takes someone out of the fight as fled; false for a ladder boss, who never runs (Sam's call), and
 * for anyone pinned down, who runs once the pin ends (pins.ts).
 */
export function flee(c: Combatant): boolean {
  if (c.boss) return false;
  if (c.pinned) {
    c.pinned = { ...c.pinned, runs: true };
    return false;
  }
  freeSpot(c);
  c.status = 'fled';
  return true;
}

/** How the log says someone who should have fled is still here. */
export const staysPut = (c: Combatant, otherwise: string): string =>
  c.pinned?.runs ? `${c.name} would run, but is pinned down.` : otherwise;

export const hasWorkingVehicle = (b: Battle, side: Side): boolean =>
  b.combatants.some((c) => c.side === side && c.kind === 'vehicle' && isUp(c));

/** A hexed engine: stalled through this round (8g). */
export const stalled = (b: Battle, v: Combatant): boolean =>
  v.spell.stalledUntil !== null && v.spell.stalledUntil >= b.round;

/** The driver at a vehicle's wheel, if anyone is (2.4.8). */
export function driverOf(b: Battle, vehicleId: string): Combatant | undefined {
  return b.combatants.find((c) => c.aboard === vehicleId && c.driving && isUp(c));
}

/** A vehicle with someone at the wheel is moving. */
export function moving(b: Battle, vehicleId: string): boolean {
  const v = b.combatants.find((c) => c.id === vehicleId);
  // A hexed engine stalls it (8g).
  return driverOf(b, vehicleId) !== undefined && !(v && stalled(b, v));
}

/** 2.4.8.1-2.4.8.2: all aboard take the wrecking hit (half on a Luck save), then the crash. */
function wreck(b: Battle, rng: Rng, vehicle: Combatant, damage: number): void {
  const crashing = moving(b, vehicle.id);
  for (const c of b.combatants.filter((x) => x.aboard === vehicle.id)) {
    c.aboard = null;
    c.driving = false;
    c.band = 'close';
    if (!isUp(c)) continue;
    hurt(b, rng, c, wreckDamage(damage, cwnSave(rng, c.luckSave).success), false);
    if (!isUp(c)) continue;
    const outcome = crashing
      ? crashOutcome(cwnSave(rng, c.physicalSave).success, cwnSave(rng, c.luckSave).success)
      : 'unhurt';
    if (outcome === 'half-hp') hurt(b, rng, c, Math.floor(c.maxHp / 2), false);
    if (outcome === 'mortally-wounded') {
      c.hurtRound = b.round;
      fall(b, rng, c, false, c.hp, true);
    }
    if (!isUp(c)) continue;
    // Foes drop out while they have a vehicle; the crew fights on on foot (Wreck survivors).
    if (vehicle.side === 'enemy' && hasWorkingVehicle(b, 'enemy') && flee(c))
      b.log.push(`${c.name} is left behind at the wreck.`);
    else b.log.push(`${c.name} crawls out of the wreck.`);
  }
}

/** 2.5.1, 2.5.6: what 0 HP means for each kind; `injured` is a Major Injury, no save (2.4.8.2). */
function fall(
  b: Battle,
  rng: Rng,
  c: Combatant,
  nonLethal: boolean,
  damage: number,
  injured = false,
): void {
  c.hp = 0;
  leaveSpot(c);
  delete c.pinned;
  if (nonLethal) {
    c.status = 'down';
    b.log.push(`${c.name} is knocked out.`);
  } else if (c.kind === 'vehicle') {
    c.status = 'destroyed';
    b.log.push(`${c.name} is ${c.side === 'party' ? 'disabled' : 'wrecked'}.`);
    wreck(b, rng, c, damage);
  } else if (c.kind === 'drone' || c.kind === 'machine') {
    c.status = 'destroyed';
    b.log.push(`${c.name} is destroyed.`);
  } else if (c.kind === 'spirit') {
    // 6.2.4: destroyed, it vanishes.
    c.status = 'destroyed';
    b.log.push(`${c.name} is destroyed and vanishes.`);
  } else if (c.kind === 'npc' && !hired(c)) {
    c.status = 'dead';
    b.log.push(`${c.name} is killed.`);
  } else if (c.frail) {
    c.status = 'dead';
    b.log.push(`${c.name}, still Frail, is killed.`);
  } else {
    const injury =
      injured || (c.traumatized && !cwnSave(rng, c.physicalSave).success)
        ? rollMajorInjury(rng).injury
        : null;
    const with_ = injury ? `, with a major injury (${injury})` : '';
    if (injury === 'instant-death') {
      c.status = 'dead';
      b.log.push(`${c.name} is killed outright.`);
    } else if (c.graced?.vitality) {
      // 6.3.1.1 Refulgent Vitality: stable at once, unless killed outright.
      c.status = 'stable';
      b.log.push(`${c.name} falls, and their flesh knits: stable${with_}.`);
    } else {
      c.status = 'mortal';
      c.fellRound = b.round;
      b.log.push(`${c.name} is mortally wounded${with_}.`);
      biostabilize(b, rng, c);
    }
  }
}

/** Damage to hit points, falling at 0. */
export function hurt(b: Battle, rng: Rng, c: Combatant, amount: number, nonLethal: boolean): void {
  if (amount <= 0) return;
  c.hp -= amount;
  // 6.1.3.2: hurt this round, a mage can't cast.
  c.hurtRound = b.round;
  if (c.hp <= 0) fall(b, rng, c, nonLethal, amount);
}
