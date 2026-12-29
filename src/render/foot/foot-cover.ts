// Cover as a Chrome fight on foot shows it: on plates, in the panel, and on the ground
// (src/game/cwn/combat/spots.ts). Pure.
import { holdersOf, penaltyOf, spotOf, type Spot } from '../../game/cwn/combat/spots.ts';
import type { Battle, Combatant } from '../../game/cwn/combat/types.ts';
import type { Free } from './foot-cells.ts';

export interface CoverMark {
  heavy: boolean;
  /** What it takes off a shot: "−4". */
  takes: string;
  /** "Heavy cover: concrete wall". */
  words: string;
}

/** What a spot takes off a shot, before any Gunlink: "−4". */
export const signed = (s: Pick<Spot, 'cover'>): string => `−${-penaltyOf(s)}`;

const markFor = (s: Spot): CoverMark => ({
  heavy: s.cover === 'heavy',
  takes: signed(s),
  words: `${s.cover === 'heavy' ? 'Heavy' : 'Light'} cover: ${s.name}`,
});

/** The cover someone is in, or null: their spot's, or half cover where none is drawn (2.4.5.2). */
export function coverMark(b: Battle, c: Combatant): CoverMark | null {
  const s = spotOf(b, c);
  if (s) return markFor(s);
  return c.cover ? { heavy: false, takes: signed({ cover: 'light' }), words: 'In cover' } : null;
}

/** A spot with room for one more, as the scene draws and names it. */
export interface FreeSpot extends Free, CoverMark {}

/** Every spot with room left, given everyone as they are shown. */
export const freeSpots = (b: Battle, shown: readonly Combatant[]): FreeSpot[] =>
  (b.ground?.spots ?? []).flatMap((s, order) =>
    holdersOf({ ...b, combatants: [...shown] }, s).length < s.room
      ? [{ ...{ spot: s.id, art: s.art, order, side: s.side, band: s.band }, ...markFor(s) }]
      : [],
  );

/** How many pieces of cover the side with the most has. */
export const mostPieces = (b: Battle): number => {
  const of = (side: string) => (b.ground?.spots ?? []).filter((s) => s.side === side).length;
  return Math.max(of('party'), of('enemy'));
};
