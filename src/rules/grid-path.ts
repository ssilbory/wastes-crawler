// The shortest way across a grid level (docs/rules-adaptation.md, Dungeon exploration and Chrome
// Wastes: Walking to a square): a breadth-first search through the squares a walk may enter, over
// the edges it may cross, trying north, east, south, then west. Not from the SRD.
import { ahead, cellKey, FACINGS, type Cell, type Facing } from './grid.ts';

/** One step of a walk to a square, or how it ended. */
export type WalkResult =
  | { kind: 'moved' }
  | { kind: 'arrived' }
  /** `reason` is for the player; none when what stopped it shows for itself (an encounter). */
  | { kind: 'stopped'; reason: string | null };

/**
 * The way from one square to another, one square a step, or null if there is none. `enter` says
 * which squares the walk may stand on, `cross` which edges it may go through.
 */
export function gridPath(
  from: Cell,
  to: Cell,
  enter: (c: Cell) => boolean,
  cross: (c: Cell, side: Facing) => boolean,
): Cell[] | null {
  if (!enter(to)) return null;
  const goal = cellKey(to);
  const back = new Map<string, Cell | null>([[cellKey(from), null]]);
  const queue: Cell[] = [from];
  for (let c = queue.shift(); c; c = queue.shift()) {
    if (cellKey(c) === goal) {
      const path: Cell[] = [];
      for (let at = c; cellKey(at) !== cellKey(from); at = back.get(cellKey(at)) as Cell)
        path.push(at);
      return path.reverse();
    }
    for (const side of FACINGS) {
      const next = ahead(c, side);
      if (back.has(cellKey(next)) || !enter(next) || !cross(c, side)) continue;
      back.set(cellKey(next), c);
      queue.push(next);
    }
  }
  return null;
}

/** The way to face to step from one square into the next beside it. */
export const facingTo = (from: Cell, to: Cell): Facing =>
  to.y < from.y ? 'n' : to.y > from.y ? 's' : to.x > from.x ? 'e' : 'w';

/** The turn from one facing to another, or null when already facing it. */
export function turnTo(from: Facing, to: Facing): 'right' | 'around' | 'left' | null {
  return ([null, 'right', 'around', 'left'] as const)[
    (FACINGS.indexOf(to) - FACINGS.indexOf(from) + 4) % 4
  ] as 'right' | 'around' | 'left' | null;
}
