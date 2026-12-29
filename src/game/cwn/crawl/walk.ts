// Walking a crawl site (Sam's calls, docs/rules-adaptation.md, Chrome Wastes: Crawl sites): in from
// the rig and back out, turning and stepping a minute a square (2.1.3), stairs between levels,
// spotting traps ahead with Notice, and what waits on a square or watches down a corridor.
import type { CrawlTrap, WastesWorld } from '../../../data/schemas/cwn/index.ts';
import type { Cell, Facing } from '../../../data/schemas/index.ts';
import { eighthsFor } from '../../../rules/cwn/crawl.ts';
import { cwnSkillCheck } from '../../../rules/cwn/core.ts';
import { ahead, cellKey, turn } from '../../../rules/grid.ts';
import type { Rng } from '../../../rules/rng.ts';
import { operatorSheet } from '../sheet.ts';
import { artSkillBonus } from '../graced.ts';
import { raceNotice } from '../race.ts';
import { syncJobs } from '../jobs/progress.ts';
import { passSteps } from '../wastes/infection.ts';
import { siteHere } from '../wastes/sites.ts';
import { addLog, type WastesContext } from '../wastes/world.ts';
import { spend, springTrap } from './hazards.ts';
import { bossFight, checkCleared, rungOf } from './ladder.ts';
import { deviceQuiet } from '../net/effects.ts';
import { leaveHackerBehind, leaveNetwork, rejoinHacker, tiedToJack } from '../net/session.ts';
import { bunkAt, cameraSees, inVehicle, joinBattle } from './raid.ts';
import { foesFight } from './site-foes.ts';
import {
  crawlSite,
  featureKey,
  here,
  levelsOf,
  liveAt,
  lockKey,
  mapOf,
  siteState,
  stairsAt,
  inSight,
  walkers,
  type Crawl,
  type Here,
} from './levels.ts';

export { inSight };

const FACINGS: Facing[] = ['n', 'e', 's', 'w'];

/** The level's stairs: every level has its way up, and all but the last a way down (crawl-check.ts). */
const findCell = (h: Pick<Here, 'map'>, kind: 'up' | 'down'): Cell =>
  Array.from({ length: h.map.width * h.map.height }, (_, i) => ({
    x: i % h.map.width,
    y: Math.floor(i / h.map.width),
  })).find((c) => h.map.cell(c) === kind) as Cell;
const openSide = (h: Pick<Here, 'map'>, c: Cell): Facing =>
  FACINGS.find((f) => h.map.edge(c, f) !== 'wall') as Facing;

/** Marks the square and what's in sight down the corridor ahead as seen. */
function look(h: Here): void {
  const seen = new Set(h.crawl.seen[h.crawl.level] ?? []);
  let c = h.crawl.at;
  seen.add(cellKey(c));
  for (let i = 0; i < 3 && h.map.edge(c, h.crawl.facing) === 'open'; i++) {
    c = ahead(c, h.crawl.facing);
    seen.add(cellKey(c));
  }
  h.crawl.seen = { ...h.crawl.seen, [h.crawl.level]: [...seen] };
}

function blocked(ctx: WastesContext, w: WastesWorld): string | null {
  if (!w.crawl) return 'the crew isn’t in a site';
  return w.crawl.fight ? 'deal with the foes first' : inVehicle(ctx, w);
}

/** Goes into a crawl site, or a raider camp walked as one, at its first level's way up. */
export function enterCrawl(
  ctx: WastesContext,
  w: WastesWorld,
  id: string,
  raid: Crawl['raid'] = null,
): Crawl {
  const site = crawlSite(ctx, id);
  siteState(ctx, w, site);
  const first = { map: mapOf(levelsOf(ctx, w, site)[0] as Parameters<typeof mapOf>[0]) };
  const at = findCell(first, 'up');
  w.crawl = {
    site: id,
    level: 0,
    at,
    facing: openSide(first, at),
    minutes: 0,
    alerted: false,
    seen: {},
    hacker: null,
    link: null,
    fight: null,
    raid,
  };
  look(here(ctx, w));
  return w.crawl;
}

/** Goes into the crawl site where the rig stands; the rig waits at the entrance. */
export function enterSite(ctx: WastesContext, w: WastesWorld): string | null {
  if (w.over) return 'the game is over';
  if (w.encounter) return 'deal with the encounter first';
  if (w.crawl) return 'the crew is already inside';
  const id = siteHere(ctx, w)?.crawl;
  if (!id) return 'there’s no crawl site here';
  enterCrawl(ctx, w, id);
  const from = w.away ? 'The party' : 'The crew leaves the rig at the entrance and';
  addLog(w, `${from} goes into ${crawlSite(ctx, id).name}.`);
  return null;
}

/** Out of the site, the time inside coming off the day; true if the crew is still as it was. */
export function exitCrawl(ctx: WastesContext, w: WastesWorld): boolean {
  const crawl = w.crawl as Crawl;
  const eighths = eighthsFor(crawl.minutes, ctx.crawl.rules.minutesPerEighth);
  const { away } = w;
  leaveNetwork(w);
  w.crawl = null;
  // Used mods rested minute by minute inside, so the way out adds no rest.
  passSteps(ctx, w, Math.min(ctx.content.travel.stepsPerDay - w.steps, eighths), 0);
  return !w.over && w.away === away;
}

/** Climbs back out to the rig from the first level's way up; the time inside comes off the day. */
export function leaveSite(ctx: WastesContext, w: WastesWorld): string | null {
  const why = blocked(ctx, w);
  if (why) return why;
  const h = here(ctx, w);
  if (stairsAt(h, h.crawl.at) !== 'out') return 'the way out is the first level’s stairs up';
  if (h.crawl.raid?.ride) return 'drive the vehicle to the rig, or leave it';
  if (!exitCrawl(ctx, w)) return null;
  addLog(w, `The crew comes back out of ${h.site.name} after ${h.crawl.minutes} minutes.`);
  return null;
}

export function turnCrew(w: WastesWorld, by: 'left' | 'right' | 'around'): string | null {
  if (!w.crawl) return 'the crew isn’t in a site';
  const why = w.crawl.fight ? 'deal with the foes first' : null;
  if (why) return why;
  (w.crawl as Crawl).facing = turn((w.crawl as Crawl).facing, by);
  return null;
}

/** What's waiting where the crew stands, or watching it: placed foes, sentry guns, cameras. */
function arrive(ctx: WastesContext, w: WastesWorld, rng: Rng, h: Here): void {
  // A trap that roused the camp may have brought it running already.
  if (h.crawl.fight) return;
  const boss = liveAt(h, h.crawl.at).find((f) => f.kind === 'boss');
  if (boss?.kind === 'boss') {
    const rung = rungOf(ctx, boss.rung);
    h.crawl.fight = bossFight(ctx, rng, h.crawl.level, boss);
    addLog(
      w,
      rung.boss ? `${rung.boss.name} is waiting.` : 'The core wakes, and its guards turn as one.',
    );
    return;
  }
  const foes = liveAt(h, h.crawl.at).find((f) => f.kind === 'foes');
  if (foes?.kind === 'foes' && h.crawl.raid) {
    bunkAt(ctx, w, rng, h, foes);
    return;
  }
  if (foes?.kind === 'foes') {
    h.crawl.fight = foesFight(ctx, w, rng, foes.foes, featureKey(h.crawl.level, foes));
    addLog(w, 'Foes! They were waiting here.');
    return;
  }
  // Cameras and sentry guns the hacker has blinded, turned off, or taken don't count (net/effects.ts).
  const watched = inSight(h, h.crawl.at, ctx.crawl.rules.sight)
    .flatMap((c) => liveAt(h, c))
    .filter((f) => !deviceQuiet(w, h.site.id, featureKey(h.crawl.level, f)));
  const sentry = watched.find((f) => f.kind === 'sentry');
  if (sentry?.kind === 'sentry') {
    const fight = {
      key: featureKey(h.crawl.level, sentry),
      foes: null,
      sentry: sentry.sentry,
      rung: null,
      count: 1,
    };
    addLog(w, 'A sentry gun whirs round and opens fire.');
    if (h.crawl.raid) joinBattle(ctx, w, fight);
    else h.crawl.fight = fight;
    return;
  }
  if (h.crawl.raid) cameraSees(ctx, w, h, watched);
  else if (!h.crawl.alerted && watched.some((f) => f.kind === 'camera')) {
    h.crawl.alerted = true;
    addLog(w, 'A camera turns to follow the crew. The site is alerted.');
  }
  // An older save may have left only foes the site no longer keeps, with no fight to clear it by.
  if (!h.crawl.raid && !h.state.cleared) {
    checkCleared(ctx, w, rng);
    if (h.state.cleared) syncJobs(ctx, w, rng);
  }
}

export type StepWay = 'forward' | 'back' | 'left' | 'right';
const sideFor = (f: Facing, way: StepWay): Facing =>
  way === 'forward' ? f : way === 'back' ? turn(f, 'around') : turn(f, way);

/**
 * A step to the next square, a minute of mission time. A trap there that no one has spotted gets a
 * Notice check from the crew's sharpest eyes: spotted, the crew stops short; missed, it goes off on
 * the lead. A spotted trap can't be walked into: disarm it or go round.
 */
export function stepCrew(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  way: StepWay,
): string | null {
  const why = blocked(ctx, w) ?? tiedToJack(w);
  if (why) return why;
  const h = here(ctx, w);
  const side = sideFor(h.crawl.facing, way);
  const edge = h.map.edge(h.crawl.at, side);
  if (edge === 'wall' || edge === 'secret') return 'a wall blocks the way';
  if (
    h.map.locked(h.crawl.at, side) &&
    !h.state.unlocked.includes(lockKey(h.crawl.level, h.crawl.at, side))
  )
    return 'the door is locked';
  const to = ahead(h.crawl.at, side);
  const trap = liveAt(h, to).find((f) => f.kind === 'trap');
  const kind =
    trap?.kind === 'trap' ? (ctx.crawl.traps.find((t) => t.id === trap.trap) as CrawlTrap) : null;
  const key = trap ? featureKey(h.crawl.level, trap) : '';
  if (trap && h.state.spotted.includes(key))
    return `a ${(kind as CrawlTrap).name.toLowerCase()} is in the way: disarm it or go round`;
  if (trap && spots(ctx, w, rng, (kind as CrawlTrap).notice)) {
    h.state.spotted.push(key);
    addLog(w, `The crew spots a ${(kind as CrawlTrap).name.toLowerCase()} ahead.`);
    return null;
  }
  leaveHackerBehind(w);
  h.crawl.at = to;
  rejoinHacker(w);
  look(h);
  if (trap) {
    const behind = h.crawl.hacker;
    h.state.done.push(key);
    springTrap(ctx, w, rng, kind as CrawlTrap, (walkers(w)[0] as WastesWorld['crew'][number]).id);
    // The trap killed the walkers: the game is over, or the hacker is the crew where they sit.
    if (w.over || !w.crawl || (behind && !w.crawl.hacker)) return null;
  }
  arrive(ctx, w, rng, h);
  spend(ctx, w, rng, ctx.crawl.rules.minutesPerStep);
  return null;
}

/** The crew's best Notice check (Int or Wis) against a difficulty. */
function spots(ctx: WastesContext, w: WastesWorld, rng: Rng, difficulty: number): boolean {
  const eyes = walkers(w).map((o) => {
    const m = operatorSheet(ctx.data, ctx.rules, o).modifiers;
    // Arcane Skill in Notice: +1 (6.3.1.1).
    return {
      skill: o.skills.notice ?? null,
      mod:
        Math.max(m.int, m.wis) +
        artSkillBonus(ctx.data, o, 'notice', ctx.rules.mods) +
        raceNotice(ctx.rules, o),
    };
  });
  const score = (e: (typeof eyes)[number]) => (e.skill ?? -1) + e.mod;
  const best = eyes.find((e) => score(e) === Math.max(...eyes.map(score))) as (typeof eyes)[number];
  return cwnSkillCheck(rng, best.skill, best.mod, difficulty).success;
}

/** Takes the stairs where the crew stands, a minute's climb. */
export function takeStairs(ctx: WastesContext, w: WastesWorld, rng: Rng): string | null {
  const why = blocked(ctx, w) ?? tiedToJack(w);
  if (why) return why;
  const h = here(ctx, w);
  const kind = h.map.cell(h.crawl.at);
  if (kind !== 'up' && kind !== 'down') return 'there are no stairs here';
  if (kind === 'up' && h.crawl.level === 0) return 'that’s the way out';
  const level = h.crawl.level + (kind === 'down' ? 1 : -1);
  const next = { map: mapOf(h.levels[level] as Parameters<typeof mapOf>[0]) };
  const at = findCell(next, kind === 'down' ? 'up' : 'down');
  leaveHackerBehind(w);
  Object.assign(h.crawl, { level, at, facing: openSide(next, at) });
  rejoinHacker(w);
  const there = here(ctx, w);
  look(there);
  addLog(w, `The crew goes ${kind === 'down' ? 'down' : 'up'} to ${there.level.name}.`);
  arrive(ctx, w, rng, there);
  spend(ctx, w, rng, ctx.crawl.rules.minutesPerStep);
  return null;
}
