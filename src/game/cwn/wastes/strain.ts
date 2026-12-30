// System Strain in the wastes (vendor/cwn-srd/ 2.5.2): the operator's maximum, with the lifestyle
// change (3.2.1) and a Ward of Calm, less the cyber's, linked magic items' (6.4.2), and what they
// carry from spells, overcasting, and infection.
import type { Operator, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { operatorSheet } from '../sheet.ts';
import { livingStrain, quarteredStrain } from './care.ts';
import { linksOf, wardOf } from './links.ts';
import type { WastesContext } from './world.ts';

/** Room left for more Strain: negative once it's past the maximum (infection does that). */
export function strainSlack(
  ctx: WastesContext,
  w: WastesWorld,
  o: Operator,
  /** The change to the maximum from how they live. */
  living = livingStrain(ctx, w, o),
): number {
  const cyber = operatorSheet(ctx.data, ctx.rules, o).cyber;
  const max = cyber.strainMax + living + wardOf(ctx, w, o.id, 'strain');
  return max - cyber.strain - linksOf(w, o.id) - (w.strain[o.id] ?? 0);
}

/** The same for someone living in quarters, whatever the rig has: what an infection must pass. */
export const quarteredSlack = (ctx: WastesContext, w: WastesWorld, o: Operator): number =>
  strainSlack(ctx, w, o, quarteredStrain(ctx, w, o));

/** How much more System Strain the operator can take (2.5.2). */
export const strainRoom = (ctx: WastesContext, w: WastesWorld, o: Operator): number =>
  Math.max(0, strainSlack(ctx, w, o));
