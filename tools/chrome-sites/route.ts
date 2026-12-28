// Where a bot goes in a crawl site: the nearest thing left to do on the level, round locks and
// spotted traps where it can. It knows the whole level, but keeps off the squares of foes it isn't
// after, and out of a boss's until the rest is done.
import type { CrawlFeature } from '../../src/data/schemas/cwn/index.ts';
import { featureKey, liveAt, type Here } from '../../src/game/cwn/crawl/levels.ts';
import { cellKey, type Cell, type Facing } from '../../src/rules/grid.ts';
import type { Locksmiths } from './locks.ts';
import { shutLock, wayThrough } from './walk.ts';

export interface Task {
  key: string;
  feature: CrawlFeature;
}

/** What a run remembers: whether it hunts bosses, what it's after, and the locks it can open. */
export interface Plan {
  boss: boolean;
  after: string | null;
  locks: Locksmiths;
}

const FOES = ['foes', 'sentry', 'boss'];
const WANTED = [...FOES, 'cache', 'safe'];

export const isFoe = (t: Task): boolean => FOES.includes(t.feature.kind);

/** What's left to do on this level, reachable or not, but for safes the crew can't open. */
export const tasksOf = (h: Here, p: Plan): Task[] =>
  h.level.features
    .map((feature) => ({ key: featureKey(h.crawl.level, feature), feature }))
    .filter(
      ({ key, feature }) =>
        WANTED.includes(feature.kind) &&
        (p.boss || feature.kind !== 'boss') &&
        !h.state.done.includes(key) &&
        (feature.kind !== 'safe' || p.locks.opens(feature.difficulty) !== null),
    );

/** Whether a crew can go through a door: open, or with a lock they can open. */
const canPass =
  (h: Here, p: Plan) =>
  (c: Cell, side: Facing): boolean =>
    !shutLock(h, c, side) || p.locks.door(h, c, side) !== null;

/** Whether locks the crew can't open are what keeps them from a square. */
export const lockedAway = (h: Here, p: Plan, to: Cell): boolean =>
  !wayThrough(h, to, () => true, canPass(h, p));

interface Way {
  cells: Cell[];
  /** 0 with nothing in the way, 1 through a lock, 2 through a spotted trap. */
  worst: number;
}

/** The way to a square with the least trouble in it, by the squares allowed. */
export function wayTo(
  h: Here,
  p: Plan,
  to: Cell,
  allowed: (c: Cell) => boolean = () => true,
): Way | null {
  const at = cellKey(to);
  const clear = (c: Cell) =>
    allowed(c) &&
    (cellKey(c) === at || !liveAt(h, c).some((f) => f.kind === 'foes' || f.kind === 'boss'));
  const trapped = (c: Cell) =>
    liveAt(h, c).some(
      (f) => f.kind === 'trap' && h.state.spotted.includes(featureKey(h.crawl.level, f)),
    );
  const open = (c: Cell, side: Facing) => !shutLock(h, c, side);
  const works = canPass(h, p);
  const ways = [
    () => wayThrough(h, to, (c) => clear(c) && !trapped(c), open),
    () => wayThrough(h, to, (c) => clear(c) && !trapped(c), works),
    () => wayThrough(h, to, clear, works),
  ];
  for (const [worst, way] of ways.entries()) {
    const cells = way();
    if (cells) return { cells, worst };
  }
  return null;
}

/** The task in hand if it still stands, or the easiest and nearest to reach, a boss the last. */
export function nextTask(h: Here, p: Plan): { task: Task; way: Cell[] } | null {
  const tasks = tasksOf(h, p);
  const inHand = tasks.find((t) => t.key === p.after);
  const same = inHand && wayTo(h, p, inHand.feature.at);
  if (same) return { task: inHand, way: same.cells };
  const order = (t: Task, way: Way) =>
    (t.feature.kind === 'boss' ? 1e6 : 0) + way.worst * 1e3 + way.cells.length;
  const best = tasks
    .flatMap((task) => {
      const way = wayTo(h, p, task.feature.at);
      return way ? [{ task, way: way.cells, order: order(task, way) }] : [];
    })
    .sort((a, b) => a.order - b.order)[0];
  p.after = best?.task.key ?? null;
  return best ?? null;
}
