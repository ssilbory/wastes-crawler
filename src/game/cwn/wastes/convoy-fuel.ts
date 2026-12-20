// Fuel for the vehicles of the group being played (docs/rules-adaptation.md, Chrome Wastes: Fuel,
// Kept vehicles): the rig and each driven kept vehicle burn their own tanks, then the jerrycans; a
// party out in a kept vehicle burns its tank, then the jerrycans it took. Towed vehicles burn none.
import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { drawFuel, fuelShort } from '../../../rules/cwn/convoy.ts';
import { fuelPerHex } from '../../../rules/cwn/raids.ts';
import { fuelForSteps } from '../../../rules/cwn/wastes.ts';
import { driven, fleetDaily, rigFleet } from './fleet.ts';
import { onFoot, partyVehicle } from './party.ts';
import { rigDaily, type WastesContext } from './world.ts';

interface Draw {
  tanks: number[];
  burns: number[];
  cans: number;
  /** Puts the tanks and jerrycans left back. */
  apply: (tanks: readonly number[], cans: number) => void;
}

/** What a hex of `steps` eighths draws on, or null for a party on foot, which burns none. */
function hexDraw(ctx: WastesContext, w: WastesWorld, steps: number): Draw | null {
  const { stepsPerDay } = ctx.content.travel;
  const { away } = w;
  if (away && onFoot(w)) {
    const v = partyVehicle(w);
    if (!v) return null;
    return {
      tanks: [v.fuel],
      burns: [fuelPerHex(fleetDaily(ctx, v), steps, stepsPerDay, v.fault)],
      cans: away.fuel,
      apply: ([tank], cans) => {
        v.fuel = tank as number;
        away.fuel = cans;
      },
    };
  }
  const fleet = rigFleet(w).filter(driven);
  return {
    tanks: [w.rig.fuel, ...fleet.map((v) => v.fuel)],
    burns: [
      fuelForSteps(rigDaily(ctx, w), steps, stepsPerDay),
      ...fleet.map((v) => fuelPerHex(fleetDaily(ctx, v), steps, stepsPerDay, v.fault)),
    ],
    cans: w.rig.spare,
    apply: ([rig, ...tanks], cans) => {
      w.rig.fuel = rig as number;
      fleet.forEach((v, i) => (v.fuel = tanks[i] as number));
      w.rig.spare = cans;
    },
  };
}

const sum = (xs: readonly number[]): number => xs.reduce((s, x) => s + x, 0);

/**
 * A drive of `steps` eighths for the group's vehicles: the fuel it burns, the fuel aboard, and what
 * the group still lacks; null for a party on foot.
 */
export function driveFuel(
  ctx: WastesContext,
  w: WastesWorld,
  steps: number,
): { need: number; carried: number; short: number } | null {
  const d = hexDraw(ctx, w, steps);
  if (!d) return null;
  const short = fuelShort(d.tanks, d.burns, d.cans);
  return { need: sum(d.burns), carried: sum(d.tanks) + d.cans, short };
}

/** Fuel the group still lacks for a hex of `steps` eighths; 0 when it has enough. */
export const hexShort = (ctx: WastesContext, w: WastesWorld, steps: number): number =>
  driveFuel(ctx, w, steps)?.short ?? 0;

/** Burns a hex's fuel; false, burning none, when there isn't enough. */
export function burnHex(ctx: WastesContext, w: WastesWorld, steps: number): boolean {
  const d = hexDraw(ctx, w, steps);
  if (!d) return true;
  const left = drawFuel(d.tanks, d.burns, d.cans);
  if (left) d.apply(left.tanks, left.cans);
  return left !== null;
}

/** Whether the fuel won't last another whole day's driving. */
export const dayShort = (ctx: WastesContext, w: WastesWorld): boolean =>
  hexShort(ctx, w, ctx.content.travel.stepsPerDay) > 0;
