import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { guardsOf, onFoot, party, partyGuards } from './party.ts';
import { priceHere } from './sites.ts';
import { addLog, fittedTank, type WastesContext } from './world.ts';

/** The most fuel a party on foot can carry: so much for each operator and guard (Sam's call). */
export function footFuelMost(ctx: WastesContext, w: WastesWorld, stay?: readonly string[]): number {
  const goers = stay
    ? [...w.crew, ...guardsOf(w)].filter((x) => !stay.includes(x.id)).length
    : party(w).length + partyGuards(w).length;
  return goers * ctx.content.fuel.footUnits;
}

/**
 * Room for fuel: the tank, out of a party's reach, and the jerrycans both groups share out. A
 * party on foot also stops at what it can carry.
 */
export function fuelSpace(ctx: WastesContext, w: WastesWorld): { fuel: number; spare: number } {
  const carried = w.away?.fuel ?? 0;
  const shared = Math.max(0, ctx.content.fuel.spareUnits - w.rig.spare - carried);
  const foot = onFoot(w);
  return {
    fuel: foot ? 0 : Math.max(0, fittedTank(ctx, w) - w.rig.fuel),
    spare: foot ? Math.min(shared, Math.max(0, footFuelMost(ctx, w) - carried)) : shared,
  };
}

export function fuelPrice(ctx: WastesContext, w: WastesWorld, units: number): number {
  const dollars = units * ctx.content.fuel.unitPrice;
  // A fractional purchase can leave a tank remainder just above a whole dollar.
  const tolerance = Math.min(1e-9, dollars / 2);
  return priceHere(ctx, w, Math.ceil(dollars - tolerance));
}

/** What a full group says: a party's jerrycans share the rig's allowance. */
export const noRoomForFuel = (w: WastesWorld): string =>
  onFoot(w) ? 'the jerrycans are full' : 'the tank and the jerrycans are full';

/**
 * Purchases, barter, and scavenging fill the tank first; salvage fills the jerrycans first. A
 * party on foot has only the jerrycans it can carry, and leaves the rest behind.
 */
export function storeFuel(
  ctx: WastesContext,
  w: WastesWorld,
  units: number,
  first: 'fuel' | 'spare',
): number {
  if (units <= 0) return 0;
  const room = fuelSpace(ctx, w);
  if (w.away && onFoot(w)) {
    const poured = Math.min(units, room.spare);
    w.away.fuel += poured;
    const left = Math.round((units - poured) * 10) / 10;
    if (left > 0) addLog(w, `The party can carry no more fuel and leaves ${left} behind.`);
    return poured;
  }
  const second = first === 'fuel' ? 'spare' : 'fuel';
  const primary = Math.min(units, room[first]);
  const overflow = Math.min(units - primary, room[second]);
  w.rig[first] += primary;
  w.rig[second] += overflow;
  return primary + overflow;
}
