// The fittings and guns a crew keeps off its vehicles (docs/rules-adaptation.md, Chrome Wastes:
// Refits, Parts): what each is, putting one on or off a loadout, and selling one at a garage.
import type { Part, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { fittingsOf } from '../vehicles.ts';
import type { Loadout } from './chassis.ts';
import { dropLast } from './fit.ts';
import { garageHere } from './garage.ts';
import { payOut } from './money.ts';
import { pack } from './party.ts';
import { busy } from './sites.ts';
import { addLog, type WastesContext } from './world.ts';

export const samePart = (a: Part, b: Part): boolean => a.kind === b.kind && a.id === b.id;

/** A fitting's or a gun's own entry in the SRD's or the house list. */
const listed = (ctx: WastesContext, { kind, id }: Part) =>
  kind === 'fitting'
    ? fittingsOf(ctx.data, ctx.rules.vehicles).find((f) => f.id === id)
    : ctx.data.weapons.find((x) => x.id === id);

export const partName = (ctx: WastesContext, part: Part): string =>
  listed(ctx, part)?.name ?? part.id;

/** Its list price, before a map's markup. */
export const partCost = (ctx: WastesContext, part: Part): number => listed(ctx, part)?.cost ?? 0;

/** A vehicle's fittings, then its guns. */
export const partsOn = ({ fittings, weapons }: Omit<Loadout, 'model'>): Part[] => [
  ...fittings.map((id): Part => ({ kind: 'fitting', id })),
  ...weapons.map((id): Part => ({ kind: 'weapon', id })),
];

/** The same loadout with one more part. */
export const withPart = (l: Loadout, { kind, id }: Part): Loadout =>
  kind === 'fitting'
    ? { ...l, fittings: [...l.fittings, id] }
    : { ...l, weapons: [...l.weapons, id] };

/** The same loadout with one part fewer. */
export const withoutPart = (l: Loadout, { kind, id }: Part): Loadout =>
  kind === 'fitting'
    ? { ...l, fittings: dropLast(l.fittings, id) }
    : { ...l, weapons: dropLast(l.weapons, id) };

/** A list of parts with one of these fewer. */
export function dropPart(parts: readonly Part[], part: Part): Part[] {
  const at = parts.findIndex((p) => samePart(p, part));
  return parts.filter((_, i) => i !== at);
}

/** What a garage pays for a part: a share of its list price, the same on every map. */
export const partPrice = (ctx: WastesContext, part: Part): number =>
  Math.floor((partCost(ctx, part) * ctx.rules.vehicles.refit.salePercent) / 100);

/** Why the group being played can't sell this part now, or null. */
export function partSaleProblem(ctx: WastesContext, w: WastesWorld, part: Part): string | null {
  const why = busy(w);
  if (why) return why;
  if (!garageHere(ctx, w)) return 'that takes a garage';
  if (!pack(w).parts.some((p) => samePart(p, part))) return 'there’s no such part';
  return partPrice(ctx, part) > 0 ? null : 'it’s worth nothing to a garage';
}

/** Sells a part at the garage here, for scrap and the rest in bullets. */
export function sellPart(ctx: WastesContext, w: WastesWorld, part: Part): string | null {
  const why = partSaleProblem(ctx, w, part);
  if (why) return why;
  const goods = pack(w);
  goods.parts = dropPart(goods.parts, part);
  const price = partPrice(ctx, part);
  payOut(ctx, w, price);
  addLog(w, `The garage buys the ${partName(ctx, part)} for $${price}.`);
  return null;
}
