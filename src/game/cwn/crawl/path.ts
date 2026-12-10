// Walking to a square the crew has seen (Sam's call, 2026-12-09; docs/rules-adaptation.md, Chrome
// Wastes: Walking to a square): the shortest way through seen squares and doors, round spotted
// traps and locked doors, taken one ordinary step at a time (walk.ts, stepCrew), turning to face
// each. It stops at the square, or as soon as a step is refused, a fight starts, a trap is spotted
// or goes off, a camera alerts the site, the hacker is left behind or picked up, or the crew
// leaves the site. Seeing new squares doesn't stop it.
import type { WastesWorld } from '../../../data/schemas/cwn/index.ts';
import { cellKey, type Cell } from '../../../rules/grid.ts';
import { facingTo, gridPath, turnTo, type WalkResult } from '../../../rules/grid-path.ts';
import type { Rng } from '../../../rules/rng.ts';
import type { WastesContext } from '../wastes/world.ts';
import { featureKey, here, liveAt, lockKey, type Here } from './levels.ts';
import { stepCrew, turnCrew } from './walk.ts';

/** The way from the crew to a seen square, one square a step, or null if there is none. */
export function crawlPath(h: Here, to: Cell): Cell[] | null {
  const { level, at } = h.crawl;
  const seen = new Set(h.crawl.seen[level] ?? []);
  const spotted = (c: Cell) =>
    liveAt(h, c).some((f) => f.kind === 'trap' && h.state.spotted.includes(featureKey(level, f)));
  return gridPath(
    at,
    to,
    (c) => seen.has(cellKey(c)) && !spotted(c),
    (c, side) => {
      // A secret door is a wall to the crew; a locked door stops a walk until it is open.
      const e = h.map.edge(c, side);
      if (e !== 'open' && e !== 'door') return false;
      return !h.map.locked(c, side) || h.state.unlocked.includes(lockKey(level, c, side));
    },
  );
}

/** Faces the next square of the way and steps into it. */
export function walkCrew(ctx: WastesContext, w: WastesWorld, rng: Rng, to: Cell): WalkResult {
  if (!w.crawl || w.crawl.fight) return { kind: 'stopped', reason: null };
  const h = here(ctx, w);
  const crawl = h.crawl;
  if (cellKey(crawl.at) === cellKey(to)) return { kind: 'arrived' };
  const next = crawlPath(h, to)?.[0];
  if (!next) return { kind: 'stopped', reason: 'no known way leads there' };
  const turn = turnTo(crawl.facing, facingTo(crawl.at, next));
  if (turn) turnCrew(w, turn);
  const before = {
    at: cellKey(crawl.at),
    done: h.state.done.length,
    alerted: crawl.alerted,
    hacker: crawl.hacker,
  };
  // The way avoids walls, locked doors, and spotted traps, so stepCrew refuses nothing here.
  stepCrew(ctx, w, rng, 'forward');
  if (w.over || w.crawl !== crawl || crawl.fight) return { kind: 'stopped', reason: null };
  // Whatever else the step met made the road log: say it on the screen as well. The crew stops
  // short, without moving, on spotting a trap.
  if (
    cellKey(crawl.at) === before.at ||
    h.state.done.length > before.done ||
    crawl.alerted !== before.alerted ||
    crawl.hacker !== before.hacker
  )
    return { kind: 'stopped', reason: w.log.at(-1) as string };
  return cellKey(crawl.at) === cellKey(to) ? { kind: 'arrived' } : { kind: 'moved' };
}
