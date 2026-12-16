// NPCs riding with the crew (docs/rules-adaptation.md, Chrome Wastes: Passengers): the list every
// kind of passenger shares, and the rig's seats they and the crew fill (vendor/cwn-srd/
// Cities_Without_Number_SRD_v1.0.txt 3.9.0 Crew).
import type { Npc, Passenger, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { naturalHealing } from '../../../rules/cwn/wastes.ts';
import { fittedMods, rigStats, type WastesContext } from './world.ts';

/** A passenger's stat line; content checks keep every escort's and captive's real. */
export const statLine = (ctx: WastesContext, p: Pick<Passenger, 'npc'>): Npc =>
  ctx.data.npcs.find((n) => n.id === p.npc) as Npc;

/** Everyone aboard, crew and passengers. */
export const aboard = (w: WastesWorld): number => w.crew.length + w.passengers.length;

export const seatFree = (ctx: WastesContext, w: WastesWorld): boolean =>
  aboard(w) < rigStats(ctx, w).crew;

/** Why the rig can't go down to these mods, or null: someone aboard would lose their seat. */
export function seatsProblem(
  ctx: WastesContext,
  w: WastesWorld,
  mods: readonly string[],
): string | null {
  const left = rigStats(ctx, w, [...mods]).crew;
  const fewer = left < rigStats(ctx, w, fittedMods(w)).crew;
  return fewer && left < aboard(w)
    ? `${aboard(w)} ride in the rig, and it would seat ${left}`
    : null;
}

/** Puts someone in a free seat, unhurt. */
export function addPassenger(
  ctx: WastesContext,
  w: WastesWorld,
  p: Pick<Passenger, 'kind' | 'source' | 'name' | 'npc'>,
): void {
  w.passengers = [...w.passengers, { ...p, id: `${p.kind}-${p.source}`, hp: statLine(ctx, p).hp }];
}

export const passengerFor = (
  w: WastesWorld,
  kind: Passenger['kind'],
  source: string,
): Passenger | undefined => w.passengers.find((p) => p.kind === kind && p.source === source);

export function removePassenger(w: WastesWorld, id: string): void {
  w.passengers = w.passengers.filter((p) => p.id !== id);
}

/** 2.5.3: a night's rest heals a passenger by their hit dice, as it does the crew by level. */
export function restPassengers(ctx: WastesContext, w: WastesWorld): void {
  w.passengers = w.passengers.map((p) => {
    const { hp, hitDice } = statLine(ctx, p);
    return { ...p, hp: Math.min(hp, p.hp + naturalHealing(hitDice)) };
  });
}
