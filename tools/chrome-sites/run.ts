// One crew's go at a crawl site for pnpm chrome:sites, played by the game's own rules: every placed
// fight and sentry gun beaten and every cache and safe opened, level by level.
import type { WastesWorld } from '../../src/data/schemas/cwn/index.ts';
import { lootCache } from '../../src/game/cwn/crawl/act.ts';
import { here, stairsAt, type Crawl, type Here } from '../../src/game/cwn/crawl/levels.ts';
import { leaveSite, takeStairs } from '../../src/game/cwn/crawl/walk.ts';
import { cellKey, type Cell } from '../../src/rules/grid.ts';
import { createRng, type Rng } from '../../src/rules/rng.ts';
import { wastesCtx as ctx } from '../../src/ui/chrome/data.ts';
import type { CrewPlan } from '../chrome-fights/crews.ts';
import { Locksmiths, workOn, type Lockwork } from './locks.ts';
import { lootFrom, roundsLeft, type Haul } from './loot.ts';
import { badlyHurt, castHealing, hitPoints, LAST_DAY, packHealing, rest, WORST } from './rest.ts';
import { isFoe, lockedAway, nextTask, tasksOf, wayTo, type Plan } from './route.ts';
import { arriveAt, goIn, type Visit } from './sites.ts';
import { fightOut, takeStep } from './walk.ts';

/** More turns than any run needs: past it, the bot is going round in circles. */
const TURNS = 20_000;

export type FightKind = 'placed' | 'wandering' | 'sentry' | 'boss';
export interface Settings {
  plan: CrewPlan;
  seed: string;
  boss: boolean;
  careful: boolean;
}
export interface Report extends Haul {
  end: 'finished' | 'lost' | 'gave up';
  fights: { kind: FightKind; won: boolean; rounds: number }[];
  /** Operators dead: all of them, for a lost crew. */
  killed: number;
  /** Of those, the ones an infection took while the crew rested. */
  turned: number;
  /** Hit points left, as a share of what the crew set out with. */
  health: number;
  minutes: number;
  /** Of those, the ones spent on locks. */
  lockMinutes: number;
  bullets: number;
  /** Whether the crew ended with no bullets but those in their guns. */
  dry: boolean;
  /** Of the dollars found, those the foes left. */
  foeDollars: number;
  days: number;
  /** Whether something was left that no way led to. */
  cutOff: boolean;
}

const fightKind = (f: NonNullable<Crawl['fight']>): FightKind =>
  f.rung ? 'boss' : f.sentry ? 'sentry' : f.key ? 'placed' : 'wandering';

/** A run under way. */
interface Run {
  w: WastesWorld;
  rng: Rng;
  p: Plan;
  r: Report;
  /** Whether a lock the crew can't open kept them from foes or the stairs down. */
  shutOut: boolean;
}

function tryLock({ w, rng, r }: Run, how: Lockwork | null): boolean {
  const crawl = w.crawl as Crawl;
  const before = crawl.minutes;
  workOn(w, rng, how as Lockwork);
  r.lockMinutes += crawl.minutes - before;
  return true;
}

/** Takes the way's next step, or works the lock in it. */
function goOn(run: Run, h: Here, way: readonly Cell[]): void {
  const { at } = h.crawl;
  const unlock = () => tryLock(run, run.p.locks.door(h, at, h.crawl.facing));
  if (!takeStep(run.w, run.rng, h, way, unlock)) throw new Error(`no step from ${cellKey(at)}`);
}

const squares = (h: Here): Cell[] =>
  Array.from({ length: h.map.width * h.map.height }, (_, i) => ({
    x: i % h.map.width,
    y: Math.floor(i / h.map.width),
  }));

/** Goes to the stairs of a kind and takes them, by seen squares only on the way up. */
function climb(run: Run, h: Here, kind: 'up' | 'down'): boolean {
  const stairs = squares(h).find((c) => h.map.cell(c) === kind);
  if (!stairs) return false;
  const seen = new Set(h.crawl.seen[h.crawl.level]);
  const way = wayTo(h, run.p, stairs, (c) => kind === 'down' || seen.has(cellKey(c)));
  if (!way) return false;
  if (way.cells.length > 0) goOn(run, h, way.cells);
  else if (stairsAt(h, h.crawl.at) === 'out') leaveSite(ctx, run.w);
  else takeStairs(ctx, run.w, run.rng);
  return true;
}

/** Does the next thing on the level, or goes down; false when there's nothing left to do. */
function work(run: Run): boolean {
  const { w, rng, p, r } = run;
  const h = here(ctx, w);
  const next = nextTask(h, p);
  if (!next) {
    const left = tasksOf(h, p);
    const foes = left.filter(isFoe).map((t) => t.feature.at);
    const down = squares(h).filter((c) => h.map.cell(c) === 'down');
    if (left.length > 0) r.cutOff = true;
    if ([...foes, ...down].some((c) => lockedAway(h, p, c))) run.shutOut = true;
    return climb(run, h, 'down');
  }
  const { task, way } = next;
  if (way.length > 0) goOn(run, h, way);
  else if (task.feature.kind === 'cache') lootCache(ctx, w, rng);
  else if (task.feature.kind === 'safe') tryLock(run, p.locks.opens(task.feature.difficulty));
  else {
    // Foes who outlasted the round limit are still here: off their square, then back on it.
    const aside = squares(h).find((c) => wayTo(h, p, c)?.cells.length === 1);
    goOn(run, h, [aside as Cell]);
  }
  return true;
}

/** Does something in the site, and counts what it leaves. */
function gather<T>({ w, r }: Run, act: () => T): T {
  const [out, found] = lootFrom(w, act);
  r.dollars += found.dollars;
  r.magic += found.magic;
  r.components += found.components;
  return out;
}

function fight(run: Run): void {
  const { w, rng, r } = run;
  const kind = fightKind((w.crawl as Crawl).fight as NonNullable<Crawl['fight']>);
  const before = w.stash.bullets;
  const found = r.dollars;
  const b = gather(run, () => fightOut(w, rng));
  const spent = before - Math.max(0, roundsLeft(b));
  r.bullets += spent;
  r.dollars += spent * ctx.content.currency.bullet;
  if (kind !== 'boss') r.foeDollars += r.dollars - found;
  r.fights.push({ kind, won: b.winner === 'party', rounds: b.round });
}

/** Plays the i-th run of a site. */
export function play(v: Visit, s: Settings, i: number): Report {
  const w = arriveAt(v, s.plan, s.seed, i);
  const rng = createRng(`${s.seed}-${v.crew}-${v.site.id}-${i}`);
  const [size, health] = [w.crew.length, hitPoints(w.crew)];
  const p: Plan = { boss: s.boss, after: null, locks: new Locksmiths(w) };
  const r: Report = {
    end: 'finished',
    fights: [],
    killed: 0,
    turned: 0,
    health: 0,
    minutes: 0,
    lockMinutes: 0,
    bullets: 0,
    dry: false,
    foeDollars: 0,
    days: 0,
    cutOff: false,
    dollars: 0,
    magic: 0,
    components: 0,
  };
  const run: Run = { w, rng, p, r, shutOut: false };
  const weak = () => badlyHurt(w.crew);

  /** Nights at the rig, then back in; how the run ended, if it did. */
  function recover(): Report['end'] | null {
    const crew = w.crew.length;
    rest(w, rng);
    r.turned += crew - w.crew.length;
    if (w.over) return 'lost';
    if (w.day > LAST_DAY || w.crew.length * 2 < size) return 'gave up';
    goIn(w);
    return null;
  }

  /** One turn inside or at the rig; how the run ended, if it did. */
  function turn(): Report['end'] | null {
    const crawl = w.crawl;
    if (!crawl) return recover();
    if (crawl.fight) {
      fight(run);
      return w.over ? 'lost' : null;
    }
    if (s.careful) castHealing(w, rng, WORST);
    const before = crawl.minutes;
    const leaving = s.careful && weak();
    const busy = leaving ? climb(run, here(ctx, w), 'up') : gather(run, () => work(run));
    r.minutes += crawl.minutes - before;
    if (leaving && !busy) throw new Error(`no way out of ${v.site.name}`);
    if (w.over) return 'lost';
    if (busy) return null;
    return run.shutOut ? 'gave up' : 'finished';
  }

  if (s.careful) packHealing(w);
  goIn(w);
  let end: Report['end'] | null = null;
  for (let n = 0; n < TURNS && !end; n++) end = turn();
  if (!end) throw new Error(`run ${i} goes in circles in ${v.site.name}`);
  r.end = end;
  r.killed = r.end === 'lost' ? size : size - w.crew.length;
  r.health = r.end === 'lost' ? 0 : hitPoints(w.crew) / health;
  r.dry = w.stash.bullets === 0;
  r.days = w.day - 1;
  return r;
}
