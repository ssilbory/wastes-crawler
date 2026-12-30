// Whether a vehicle takes a change of fittings, guns, or mods (docs/rules-adaptation.md, Chrome
// Wastes: Refits; vendor/cwn-srd/Cities_Without_Number_SRD_v1.0.txt 3.9.2, 3.9.4): it needs the
// Power, Mass, and hardpoints, but one already overloaded can change in any way that adds nothing.
import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { fittingsOf, overloads, type VehicleStats } from '../vehicles.ts';
import { fitOf, fitStats, type Fit, type VehicleRef } from './chassis.ts';
import { seatsProblem } from './passengers.ts';
import type { WastesContext } from './world.ts';

/** The first of a change's problems that the vehicle didn't have before it, or null. */
function newProblem(before: VehicleStats, after: VehicleStats): string | null {
  const was = overloads(before);
  const now = overloads(after);
  const old = [...before.problems];
  for (const p of after.problems) {
    const over = now.find((o) => o.problem === p);
    if (over) {
      if (over.by > (was.find((o) => o.room === over.room)?.by ?? 0)) return p;
      continue;
    }
    // Each old problem excuses one like it, so a second copy of a part is still a new one.
    const at = old.indexOf(p);
    if (at < 0) return p;
    old.splice(at, 1);
  }
  return null;
}

/** What's wrong with a vehicle changed like this that isn't wrong already, or null. */
export function fitProblem(
  ctx: WastesContext,
  w: WastesWorld,
  to: Partial<Fit>,
  ref: VehicleRef = 'rig',
): string | null {
  const now = fitOf(ctx, w, ref);
  return newProblem(fitStats(ctx, now), fitStats(ctx, { ...now, ...to }));
}

/** A list without its last copy of an id. */
export const dropLast = (ids: readonly string[], id: string): string[] => {
  const at = ids.lastIndexOf(id);
  return ids.filter((_, i) => i !== at);
};

type Off = { name: string; fit: Fit };

/** A vehicle with each of its fittings and guns off in turn, the lightest first. */
function eachOff(ctx: WastesContext, fit: Fit): Off[] {
  const fittings = fittingsOf(ctx.data, ctx.rules.vehicles);
  const offs = [
    ...fit.fittings.map((id) => ({
      name: `the ${fittings.find((f) => f.id === id)?.name ?? id}`,
      fit: { ...fit, fittings: dropLast(fit.fittings, id) },
    })),
    ...fit.weapons.map((id) => ({
      name: `the ${ctx.data.weapons.find((x) => x.id === id)?.name ?? id}`,
      fit: { ...fit, weapons: dropLast(fit.weapons, id) },
    })),
  ];
  const left = (o: Off) => fitStats(ctx, o.fit).massUsed;
  return offs.sort((a, z) => left(z) - left(a));
}

/**
 * What to take off so that the vehicle holds this change, by name: one part if one will do, else
 * the parts that free the most in turn. Empty if nothing that can come off is enough.
 */
function offFirst(ctx: WastesContext, w: WastesWorld, to: Fit, ref: VehicleRef): string[] {
  const names: string[] = [];
  const over = (fit: Fit) => overloads(fitStats(ctx, fit)).reduce((n, o) => n + o.by, 0);
  let fit = to;
  while (fitProblem(ctx, w, fit, ref)) {
    const offs = eachOff(ctx, fit).filter(
      (o) => over(o.fit) < over(fit) && !seatsProblem(ctx, w, o.fit, ref),
    );
    const best =
      offs.find((o) => !fitProblem(ctx, w, o.fit, ref)) ??
      offs.sort((a, z) => over(a.fit) - over(z.fit))[0];
    if (!best) return [];
    names.push(best.name);
    fit = best.fit;
  }
  return names;
}

const list = new Intl.ListFormat('en', { type: 'conjunction' });

/**
 * Why something can't come off a vehicle, or null: what's left would be too much for it, or someone
 * aboard would lose their seat. It names what to take off first.
 */
export function offProblem(
  ctx: WastesContext,
  w: WastesWorld,
  to: Partial<Fit>,
  ref: VehicleRef = 'rig',
): string | null {
  const seats = seatsProblem(ctx, w, to, ref);
  if (seats) return seats;
  const why = fitProblem(ctx, w, to, ref);
  if (!why) return null;
  const first = offFirst(ctx, w, { ...fitOf(ctx, w, ref), ...to }, ref);
  return first.length > 0 ? `${why}: take ${list.format(first)} off first` : why;
}
