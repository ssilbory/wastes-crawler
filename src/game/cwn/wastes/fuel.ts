import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { priceHere } from './sites.ts';
import { fittedTank, type WastesContext } from './world.ts';

export function fuelSpace(ctx: WastesContext, w: WastesWorld): { fuel: number; spare: number } {
  return {
    fuel: Math.max(0, fittedTank(ctx, w) - w.rig.fuel),
    spare: Math.max(0, ctx.content.fuel.spareUnits - w.rig.spare),
  };
}

export function fuelPrice(ctx: WastesContext, w: WastesWorld, units: number): number {
  const dollars = units * ctx.content.fuel.unitPrice;
  // A fractional purchase can leave a tank remainder just above a whole dollar.
  const tolerance = Math.min(1e-9, dollars / 2);
  return priceHere(ctx, w, Math.ceil(dollars - tolerance));
}

/** Purchases, barter, and scavenging fill the tank first; salvage fills the jerrycans first. */
export function storeFuel(
  ctx: WastesContext,
  w: WastesWorld,
  units: number,
  first: 'fuel' | 'spare',
): number {
  if (units <= 0) return 0;
  const room = fuelSpace(ctx, w);
  const second = first === 'fuel' ? 'spare' : 'fuel';
  const primary = Math.min(units, room[first]);
  const overflow = Math.min(units - primary, room[second]);
  w.rig[first] += primary;
  w.rig[second] += overflow;
  return primary + overflow;
}
