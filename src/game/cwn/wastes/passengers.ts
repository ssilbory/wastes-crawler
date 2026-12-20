// NPCs riding with the crew (docs/rules-adaptation.md, Chrome Wastes: Passengers): the list every
// kind of passenger shares, and the rig's seats they and the crew fill (vendor/cwn-srd/
// Cities_Without_Number_SRD_v1.0.txt 3.9.0 Crew).
import type { Npc, Passenger, Rider, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { naturalHealing } from '../../../rules/cwn/wastes.ts';
import { aboardOf, fittedOf, hostName, hostOf, hostStats, type VehicleRef } from './chassis.ts';
import { partyGuards } from './party.ts';
import { rigStats, type WastesContext } from './world.ts';

/** A passenger's stat line; content checks keep every escort's and captive's real. */
export const statLine = (ctx: WastesContext, p: Pick<Passenger, 'npc'>): Npc =>
  ctx.data.npcs.find((n) => n.id === p.npc) as Npc;

/** Everyone aboard, crew and passengers. */
export const aboard = (w: WastesWorld): number => w.crew.length + w.passengers.length;

export const seatFree = (ctx: WastesContext, w: WastesWorld): boolean =>
  aboard(w) < rigStats(ctx, w).crew;

/** Those in a vehicle's seats: the rig's crew and passengers, or a kept vehicle's riders. */
function seated(w: WastesWorld, ref: VehicleRef): number {
  if (ref === 'rig') return aboard(w);
  const guards = ref === w.away?.vehicle ? partyGuards(w).length : 0;
  return aboardOf(w, ref).length + guards;
}

/** Why a vehicle can't go down to these mods, or null: someone aboard would lose their seat. */
export function seatsProblem(
  ctx: WastesContext,
  w: WastesWorld,
  mods: readonly string[],
  ref: VehicleRef = 'rig',
): string | null {
  const left = hostStats(ctx, w, ref, [...mods]).crew;
  const fewer = left < hostStats(ctx, w, ref, fittedOf(hostOf(w, ref))).crew;
  const n = seated(w, ref);
  return fewer && left < n
    ? `${n} ride in ${hostName(ctx, w, ref)}, and it would seat ${left}`
    : null;
}

/** Puts an escort or a captive in a free seat, unhurt. */
export function addPassenger(
  ctx: WastesContext,
  w: WastesWorld,
  p: Pick<Rider, 'kind' | 'source' | 'name' | 'npc'>,
): void {
  w.passengers = [...w.passengers, { ...p, id: `${p.kind}-${p.source}`, hp: statLine(ctx, p).hp }];
}

export const passengerFor = (
  w: WastesWorld,
  kind: Rider['kind'],
  source: string,
): Passenger | undefined =>
  w.passengers.find((p) => p.kind !== 'guard' && p.kind === kind && p.source === source);

export function removePassenger(w: WastesWorld, id: string): void {
  w.passengers = w.passengers.filter((p) => p.id !== id);
}

/**
 * 2.5.3: a night's rest heals a passenger by their hit dice, as it does the crew by level, and eases
 * a guard's System Strain by a point (2.5.2).
 */
export function restPassengers(
  ctx: WastesContext,
  w: WastesWorld,
  rested: (p: Passenger) => boolean,
): void {
  w.passengers = w.passengers.map((p) => {
    if (!rested(p)) return p;
    const line = statLine(ctx, p);
    const hp = Math.min(line.hp, p.hp + naturalHealing(line.hitDice));
    return p.kind === 'guard' ? { ...p, hp, strain: Math.max(0, p.strain - 1) } : { ...p, hp };
  });
}
