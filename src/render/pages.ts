// Page maths for the pager (src/ui/Pager.tsx) and the text pages (src/ui/Pages.tsx). Pages and
// indexes count from 0. Pure.

/** How many whole rows fit a box, with `gapPx` between rows: at least 1, at most `max`. */
export function pageSize(boxPx: number, rowPx: number, gapPx: number, max = Infinity): number {
  if (rowPx <= 0) return 1;
  // Half a pixel of slack: measured heights are fractions.
  const fits = Math.floor((boxPx + gapPx + 0.5) / (rowPx + gapPx));
  return Math.max(1, Math.min(fits, max));
}

/** How many pages `n` items fill: an empty list still has one. */
export const pageCount = (n: number, size: number) => Math.max(1, Math.ceil(n / size));

/** The page that holds an item. */
export const pageOf = (index: number, size: number) => Math.floor(Math.max(0, index) / size);

/** Where an item is now: by its key, or where it last was once it is gone. */
export function placeOf(keys: readonly string[], key: string | null, last: number): number {
  const at = key === null ? -1 : keys.indexOf(key);
  return at >= 0 ? at : Math.max(0, Math.min(last, keys.length - 1));
}

/** The page a key turns to, or null for a key that turns none. */
export function pageForKey(key: string, page: number, count: number): number | null {
  if (key === 'PageUp') return Math.max(0, page - 1);
  if (key === 'PageDown') return Math.min(count - 1, page + 1);
  if (key === 'Home') return 0;
  if (key === 'End') return count - 1;
  return null;
}

/** How far a finger goes sideways to turn a page, and how many times farther than up or down. */
const SWIPE_PX = 48;
const SWIPE_SLANT = 2;

/** A touch from its first finger down to its last one up. */
export interface Drag {
  /** How far it went, to the right and down. */
  dx: number;
  dy: number;
  /** The most fingers down at once. */
  fingers: number;
  /** It began on something that uses drags itself: a text field, a slider, a log, or a map. */
  held: boolean;
}

/** The page a swipe turns to, or null for a drag that is short, slanted, or someone else's. */
export function pageForSwipe(drag: Drag, page: number, count: number): number | null {
  const { dx, dy, fingers, held } = drag;
  const across = Math.abs(dx);
  if (held || fingers !== 1 || across < SWIPE_PX || across < Math.abs(dy) * SWIPE_SLANT)
    return null;
  return dx < 0 ? Math.min(count - 1, page + 1) : Math.max(0, page - 1);
}

/** How many pages text of this full width fills, a box's width each, in one or more columns. */
export const columnCount = (textPx: number, boxPx: number, gapPx: number) =>
  // A tenth of slack for fractions: the least a page adds is one of its few columns.
  boxPx <= 0 ? 1 : Math.max(1, Math.ceil((textPx + gapPx) / (boxPx + gapPx) - 0.1));

/**
 * The page the browser meant when it scrolled a text box sideways by `byPx` to show something (a
 * focused control, a found word): it scrolls only far enough to show it, so any part of a page
 * counts as that page.
 */
export function pageScrolledTo(byPx: number, stepPx: number, page: number, count: number): number {
  if (stepPx <= 0) return page;
  const moved = byPx / stepPx;
  // The browser rounds where it scrolls to, so a pixel past a page is still that page.
  const slack = 2 / stepPx;
  const to = page + (moved > 0 ? Math.ceil(moved - slack) : Math.floor(moved + slack));
  return Math.max(0, Math.min(count - 1, to));
}

/** The page at the same place in the text after it runs to a new number of pages. */
export const samePlace = (page: number, count: number, newCount: number) =>
  Math.min(newCount - 1, Math.floor((page * newCount) / count));

/** A list with the picked row in full: side by side, one over the other, or one at a time. */
export type PaneShape = 'beside' | 'over' | 'one';

const BESIDE_REM = 34;
const BESIDE_HIGH_REM = 16;
const OVER_HIGH_REM = 24;
/** So wide that the detail says most things in a line or two, and can be lower. */
const WIDE_REM = 60;
const WIDE_HIGH_REM = 11;

/** How a list and its detail share a box this many pixels wide and high, `rem` pixels to a rem. */
export function paneShape(width: number, height: number, rem: number): PaneShape {
  const high = width >= WIDE_REM * rem ? WIDE_HIGH_REM : BESIDE_HIGH_REM;
  if (width >= BESIDE_REM * rem) return height >= high * rem ? 'beside' : 'one';
  return height >= OVER_HIGH_REM * rem ? 'over' : 'one';
}

/** Two columns of rows where the list has a wide, low box to itself. */
export const rowColumns = (shape: PaneShape, width: number, rem: number): number =>
  shape === 'one' && width >= BESIDE_REM * rem ? 2 : 1;
