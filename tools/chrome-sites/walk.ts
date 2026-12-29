// How a bot gets about a crawl site and fights in it, for pnpm raids and pnpm chrome:sites.
import type { WastesWorld } from '../../src/data/schemas/cwn/index.ts';
import { autoResolve, toPartyTurn } from '../../src/game/cwn/combat/ai.ts';
import type { Battle } from '../../src/game/cwn/combat/types.ts';
import { disarmTrap, workLock } from '../../src/game/cwn/crawl/act.ts';
import { beginCrawlFight, endCrawlFight } from '../../src/game/cwn/crawl/fight.ts';
import { here, lockKey, type Here } from '../../src/game/cwn/crawl/levels.ts';
import { stepCrew, turnCrew } from '../../src/game/cwn/crawl/walk.ts';
import type { Cell, Facing } from '../../src/rules/grid.ts';
import { facingTo, gridPath, turnTo } from '../../src/rules/grid-path.ts';
import type { Rng } from '../../src/rules/rng.ts';
import { wastesCtx as ctx } from '../../src/ui/chrome/data.ts';

export const shutLock = (h: Here, at: Cell, side: Facing): boolean =>
  h.map.locked(at, side) && !h.state.unlocked.includes(lockKey(h.crawl.level, at, side));

/** The shortest way to a square through any door, locked or not, by the squares allowed. */
export const wayThrough = (
  h: Here,
  to: Cell,
  enter: (c: Cell) => boolean = () => true,
  cross: (c: Cell, side: Facing) => boolean = () => true,
): Cell[] | null =>
  gridPath(
    h.crawl.at,
    to,
    enter,
    (c, side) => ['open', 'door'].includes(h.map.edge(c, side)) && cross(c, side),
  );

/** Picks the lock ahead, or forces it with no way to pick it. */
const pickOrForce = (w: WastesWorld, rng: Rng): boolean =>
  workLock(ctx, w, rng, 'pick') === null || workLock(ctx, w, rng, 'force') === null;

/** One step along a way, or a try at the lock in it. False if there's nothing to do. */
export function takeStep(
  w: WastesWorld,
  rng: Rng,
  h: Here,
  way: readonly Cell[] | null,
  unlock: () => boolean = () => pickOrForce(w, rng),
): boolean {
  const next = way?.[0];
  if (!next) return false;
  const turn = turnTo(h.crawl.facing, facingTo(h.crawl.at, next));
  if (turn) turnCrew(w, turn);
  if (shutLock(h, h.crawl.at, h.crawl.facing)) return unlock();
  // A spotted trap ahead is disarmed, or set off trying.
  return stepCrew(ctx, w, rng, 'forward') === null || disarmTrap(ctx, w, rng) === null;
}

/** One step toward a square by the shortest way, whatever is in it. */
export function stepToward(w: WastesWorld, rng: Rng, to: Cell): boolean {
  const h = here(ctx, w);
  return takeStep(w, rng, h, wayThrough(h, to));
}

/** The waiting fight on auto-resolve, and what it leaves. */
export function fightOut(w: WastesWorld, rng: Rng): Battle {
  const b = beginCrawlFight(ctx, w, rng);
  toPartyTurn(b, rng);
  autoResolve(b, rng);
  endCrawlFight(ctx, w, b, rng);
  return b;
}
