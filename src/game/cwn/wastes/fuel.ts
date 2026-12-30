import type { FleetVehicle, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { fleetTank, rigFleet, theVehicle } from './fleet.ts';
import { guardsOf, onFoot, party, partyGuards, partyVehicle, walking } from './party.ts';
import { priceHere } from './sites.ts';
import { addLog, fittedTank, type WastesContext } from './world.ts';

/** Fuel down to a tenth, as the party takes it, and never past `n` by float error. */
export const tenthDown = (n: number): number => Math.min(n, Math.floor(n * 10 + 1e-9) / 10);

/** The most fuel a party on foot can carry: so much for each operator and guard (Sam's call). */
export function footFuelMost(ctx: WastesContext, w: WastesWorld, stay?: readonly string[]): number {
  const goers = stay
    ? [...w.crew, ...guardsOf(w)].filter((x) => !stay.includes(x.id)).length
    : party(w).length + partyGuards(w).length;
  return goers * ctx.content.fuel.footUnits;
}

/** The tanks of the group being played: the rig's and its kept vehicles', or the party's one. */
function tanks(ctx: WastesContext, w: WastesWorld): { v: FleetVehicle | null; room: number }[] {
  const fleet = (onFoot(w) ? [partyVehicle(w)] : rigFleet(w)).filter((v) => v !== null);
  const rig = onFoot(w) ? [] : [{ v: null, room: fittedTank(ctx, w) - w.rig.fuel }];
  return [...rig, ...fleet.map((v) => ({ v, room: fleetTank(ctx, w, v) - v.fuel }))].map((t) => ({
    ...t,
    room: Math.max(0, t.room),
  }));
}

/** Room in the tanks of the group being played and in the shared jerrycans, capped on foot. */
export function fuelSpace(ctx: WastesContext, w: WastesWorld): { fuel: number; spare: number } {
  const carried = w.away?.fuel ?? 0;
  const shared = Math.max(0, ctx.content.fuel.spareUnits - w.rig.spare - carried);
  return {
    fuel: tanks(ctx, w).reduce((s, t) => s + t.room, 0),
    spare: walking(w) ? Math.min(shared, Math.max(0, footFuelMost(ctx, w) - carried)) : shared,
  };
}

export function fuelPrice(ctx: WastesContext, w: WastesWorld, units: number): number {
  const dollars = units * ctx.content.fuel.unitPrice;
  // A fractional purchase can leave a tank remainder just above a whole dollar.
  const tolerance = Math.min(1e-9, dollars / 2);
  return priceHere(ctx, w, Math.ceil(dollars - tolerance));
}

/** What a full group says: a party at its cap, or the tanks and jerrycans both groups share. */
export function noRoomForFuel(ctx: WastesContext, w: WastesWorld): string {
  const v = onFoot(w) ? partyVehicle(w) : null;
  if (v) return `${theVehicle(ctx, v)}’s tank and the jerrycans are full`;
  if (!onFoot(w))
    return `the ${rigFleet(w).length > 0 ? 'tanks' : 'tank'} and the jerrycans are full`;
  const carried = (w.away as NonNullable<WastesWorld['away']>).fuel;
  const capped = carried >= footFuelMost(ctx, w) - 1e-9;
  return capped ? 'the party can carry no more fuel' : 'the jerrycans are full';
}

/** Fills the tanks in turn, the rig's first; what doesn't fit is left. */
function fillTanks(ctx: WastesContext, w: WastesWorld, units: number): number {
  let left = units;
  for (const t of tanks(ctx, w)) {
    const put = Math.min(left, t.room);
    if (t.v) t.v.fuel += put;
    else w.rig.fuel += put;
    left -= put;
  }
  return units - left;
}

/** Fills the jerrycans: the party's own away from the rig, else the rig's. */
function fillCans(ctx: WastesContext, w: WastesWorld, units: number): number {
  const put = Math.min(units, fuelSpace(ctx, w).spare);
  if (w.away && onFoot(w)) w.away.fuel += put;
  else w.rig.spare += put;
  return put;
}

function pour(ctx: WastesContext, w: WastesWorld, units: number, first: 'fuel' | 'spare'): number {
  if (first === 'spare') {
    const cans = fillCans(ctx, w, units);
    return cans + fillTanks(ctx, w, units - cans);
  }
  const tanked = fillTanks(ctx, w, units);
  return tanked + fillCans(ctx, w, units - tanked);
}

/** Stores fuel, tanks or jerrycans first; a party on foot logs what it can't carry after `line`. */
export function storeFuel(
  ctx: WastesContext,
  w: WastesWorld,
  units: number,
  first: 'fuel' | 'spare',
  line?: (stored: number) => string,
): number {
  const stored = units > 0 ? pour(ctx, w, units, first) : 0;
  if (line) addLog(w, line(stored));
  const left = tenthDown(Math.max(0, units) - stored);
  if (onFoot(w) && left > 0)
    addLog(w, `The party can carry no more fuel and leaves ${left} behind.`);
  return stored;
}

/** A party on foot that lost hands drops the fuel it can no longer carry (Sam's call). */
export function shedFuel(ctx: WastesContext, w: WastesWorld): void {
  const { away } = w;
  if (!away || w.over || !walking(w)) return;
  const most = footFuelMost(ctx, w);
  if (away.fuel <= most + 1e-9) return;
  const left = tenthDown(away.fuel - most);
  away.fuel = most;
  addLog(w, `The party can carry only ${most} fuel now and leaves ${left} behind.`);
}
