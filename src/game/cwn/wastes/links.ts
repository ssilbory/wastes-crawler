// What the crew's linked magic items hold of them (vendor/cwn-srd/ 6.4.2): a point of permanent
// System Strain each, a committed point of Mage or Summoner Effort each for arcanists, and what
// their wards add (Sam's calls, docs/rules-adaptation.md, Chrome Wastes magic items).
import type { MagicItem, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { packs } from './party.ts';
import type { WastesContext } from './world.ts';

export const itemOf = (ctx: WastesContext, id: string): MagicItem | undefined =>
  ctx.rules.magic.treasure.items.find((i) => i.id === id);

/** The items linked to the operator, as the crew holds them, whichever group has them. */
export const linkedTo = (w: WastesWorld, id: string): WastesWorld['stash']['magic'] =>
  packs(w).flatMap((p) => p.magic.filter((m) => m.linked === id));

/** How many items are linked to the operator. */
export const linksOf = (w: WastesWorld, id: string): number => linkedTo(w, id).length;

/** The items linked to the operator, as the catalogue has them. */
export function linkedItems(ctx: WastesContext, w: WastesWorld, id: string): MagicItem[] {
  return linkedTo(w, id).flatMap((m) => {
    const item = itemOf(ctx, m.item);
    return item ? [item] : [];
  });
}

/** The best linked ward of a kind: wards of a kind don't add up. */
export function wardOf(
  ctx: WastesContext,
  w: WastesWorld,
  id: string,
  ward: Extract<MagicItem, { kind: 'charm' }>['ward'],
): number {
  return Math.max(
    0,
    ...linkedItems(ctx, w, id).map((i) => (i.kind === 'charm' && i.ward === ward ? i.bonus : 0)),
  );
}
