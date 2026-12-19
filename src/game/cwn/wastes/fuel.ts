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

/** Room in the tank (out of a party's reach) and shared jerrycans, capped for a party on foot. */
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

/** What a full group says: a party at its cap, or the jerrycans both groups share. */
export function noRoomForFuel(ctx: WastesContext, w: WastesWorld): string {
  if (!onFoot(w)) return 'the tank and the jerrycans are full';
  const carried = (w.away as NonNullable<WastesWorld['away']>).fuel;
  const capped = carried >= footFuelMost(ctx, w) - 1e-9;
  return capped ? 'the party can carry no more fuel' : 'the jerrycans are full';
}

function pour(ctx: WastesContext, w: WastesWorld, units: number, first: 'fuel' | 'spare'): number {
  const room = fuelSpace(ctx, w);
  if (w.away && onFoot(w)) {
    const poured = Math.min(units, room.spare);
    w.away.fuel += poured;
    return poured;
  }
  const second = first === 'fuel' ? 'spare' : 'fuel';
  const primary = Math.min(units, room[first]);
  const overflow = Math.min(units - primary, room[second]);
  w.rig[first] += primary;
  w.rig[second] += overflow;
  return primary + overflow;
}

/** Stores fuel, tank or jerrycans first; a party on foot logs what it can't carry after `line`. */
export function storeFuel(
  ctx: WastesContext,
  w: WastesWorld,
  units: number,
  first: 'fuel' | 'spare',
  line?: (stored: number) => string,
): number {
  const stored = units > 0 ? pour(ctx, w, units, first) : 0;
  if (line) addLog(w, line(stored));
  const left = Math.round((Math.max(0, units) - stored) * 10) / 10;
  if (onFoot(w) && left > 0)
    addLog(w, `The party can carry no more fuel and leaves ${left} behind.`);
  return stored;
}
