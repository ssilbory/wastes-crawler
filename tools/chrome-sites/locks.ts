// How a crew in pnpm chrome:sites opens locks: picked if there's any real chance of it, else
// forced, for as many tries as it takes; one they'd hardly ever open is left shut.
import type { WastesWorld } from '../../src/data/schemas/cwn/index.ts';
import { bestCheck, workLock } from '../../src/game/cwn/crawl/act.ts';
import { lockKey, type Here } from '../../src/game/cwn/crawl/levels.ts';
import type { Cell, Facing } from '../../src/rules/grid.ts';
import type { Rng } from '../../src/rules/rng.ts';
import { wastesCtx as ctx } from '../../src/ui/chrome/data.ts';

/** The least 2d6 must often come to for a try to be worth ten minutes: 11 is 1 in 12. */
const LEAST = 11;

export type Lockwork = 'pick' | 'force';

function wayIn(w: WastesWorld, difficulty: number): Lockwork | null {
  const bonus = (c: ReturnType<typeof bestCheck>) => (c ? (c.skill ?? -1) + c.mod : -Infinity);
  const pick = Math.max(
    bonus(bestCheck(ctx, w, 'sneak', 'dex', 'lockpicks')),
    bonus(bestCheck(ctx, w, 'fix', 'int', 'kit-basic-tools')),
  );
  if (difficulty - pick <= LEAST) return 'pick';
  return difficulty - bonus(bestCheck(ctx, w, 'exert', 'str', null)) <= LEAST ? 'force' : null;
}

/** How a crew opens each lock, or null for those they leave: worked out once while no one is lost. */
export class Locksmiths {
  private readonly known = new Map<string, Lockwork | null>();

  constructor(private readonly w: WastesWorld) {}

  opens(difficulty: number): Lockwork | null {
    const key = [difficulty, ...this.w.crew.map((o) => o.id)].join();
    const known = this.known.get(key);
    if (known !== undefined) return known;
    const how = wayIn(this.w, difficulty);
    this.known.set(key, how);
    return how;
  }

  door(h: Here, at: Cell, side: Facing): Lockwork | null {
    const { level } = h.crawl;
    const key = lockKey(level, at, side);
    const lock = h.level.locks.find((l) => lockKey(level, l.at, l.side) === key);
    return lock ? this.opens(lock.difficulty) : null;
  }
}

export function workOn(w: WastesWorld, rng: Rng, how: Lockwork): void {
  const why = workLock(ctx, w, rng, how);
  if (why) throw new Error(why);
}
