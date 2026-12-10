// Walking to a square the party has seen (Sam's call; docs/rules-adaptation.md, Dungeon
// exploration: Walking to a square): the shortest way through seen squares and known doors, around
// known armed traps, taken one ordinary step at a time (explore.ts, step), turning to face each.
// It stops at the square, or as soon as the step is refused, an encounter starts, the party leaves
// the level, something new comes into view, or anything makes the journal.
import { cellKey, type Cell } from '../../rules/grid.ts';
import { facingTo, gridPath, turnTo, type WalkResult } from '../../rules/grid-path.ts';
import type { GameData } from '../character/context.ts';
import type { World } from '../world/types.ts';
import { step, turnParty } from './explore.ts';
import { levelOf } from './levels.ts';
import { knownEdges } from './secrets.ts';
import { lockedAt } from './doors.ts';

export type { WalkResult };

type Underground = NonNullable<World['dungeon']>;

/** The way from the party to a seen square, one cell per step, or null if there is none. */
export function walkPath(w: World, data: GameData, to: Cell): Cell[] | null {
  const s = w.dungeon as Underground;
  // The level the party stands on has always been looked at (explore.ts, arrive).
  const seen = new Set(s.seen[s.level] as string[]);
  const traps = s.traps[s.level] ?? {};
  const edge = knownEdges(w, data);
  return gridPath(
    s.at,
    to,
    (c) => seen.has(cellKey(c)) && traps[cellKey(c)] !== 'noticed',
    (c, side) => {
      const e = edge(c, side);
      // A locked door stops a walk until it is opened (doors.ts).
      return e === 'open' || (e === 'door' && !lockedAt(w, data, c, side));
    },
  );
}

/** The nearest seen stairs the party can walk to, other than any it stands on. */
export function nearestStairs(w: World, data: GameData): Cell | null {
  const s = w.dungeon as Underground;
  let best: { at: Cell; length: number } | null = null;
  for (const { at } of levelOf(data, s.dungeon, s.level).level.links) {
    const path = walkPath(w, data, at);
    if (path && path.length > 0 && (!best || path.length < best.length))
      best = { at, length: path.length };
  }
  return best?.at ?? null;
}

/** Faces the next cell of the way and steps into it. */
export function walkStep(w: World, data: GameData, to: Cell): WalkResult {
  const s = w.dungeon as Underground;
  if (w.encounter) return { kind: 'stopped', reason: null };
  if (cellKey(s.at) === cellKey(to)) return { kind: 'arrived' };
  const next = walkPath(w, data, to)?.[0];
  if (!next) return { kind: 'stopped', reason: 'No known way leads there.' };
  const turn = turnTo(s.facing, facingTo(s.at, next));
  if (turn) turnParty(w, data, turn);
  const seen = () => (s.seen[s.level] as string[]).length;
  const before = { level: s.level, seen: seen(), log: w.log.length };
  const r = step(w, data, 'forward');
  if (!r.ok) return { kind: 'stopped', reason: r.reason };
  // A trap sprung, a message read, the light failing, or a wanderer met all make the journal.
  if (w.encounter || w.log.length > before.log || s.level !== before.level)
    return { kind: 'stopped', reason: null };
  if (seen() > before.seen) return { kind: 'stopped', reason: 'Something new comes into view.' };
  return cellKey(s.at) === cellKey(to) ? { kind: 'arrived' } : { kind: 'moved' };
}
