// A crawl site's levels and what the crew has done there (Sam's calls, docs/rules-adaptation.md,
// Chrome Wastes: Crawl sites): authored levels stay as they are; generated ones are drawn from the
// world's seed and restock every few weeks with a new layout, foes, and loot.
import { parseLevelMap, type LevelMap } from '../../../data/dungeon-map.ts';
import type {
  CrawlFeature,
  CrawlLevel,
  CrawlSite,
  WastesEncounter,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import type { Cell, Facing } from '../../../data/schemas/index.ts';
import { restockEpoch } from '../../../rules/cwn/crawl.ts';
import { ahead, FACINGS } from '../../../rules/grid.ts';
import { viewOf } from '../wastes/map.ts';
import { party } from '../wastes/party.ts';
import type { WastesContext } from '../wastes/world.ts';
import { generateLevels } from './generate.ts';
import { findHideout, hideoutSite } from './hideout-site.ts';

export type Crawl = NonNullable<WastesWorld['crawl']>;
export type SiteState = WastesWorld['sites'][string];

/** Every group of foes in a fight: the first kind, and a boss's other guards. */
export const fightGroups = (
  fight: NonNullable<Crawl['fight']>,
): { foes: WastesEncounter; count: number }[] => [
  ...(fight.foes ? [{ foes: fight.foes, count: fight.count }] : []),
  ...(fight.also ?? []),
];

/** A network nothing has touched yet. */
export const emptyNet = (): SiteState['net'] => ({
  devices: {},
  alertSteps: 0,
  botches: 0,
  fragged: {},
  damage: {},
  files: {},
  analyzed: [],
  sealed: [],
});

/** Those walking the site: the party, but for a hacker left behind, jacked in. */
export const walkers = (w: WastesWorld): WastesWorld['crew'] =>
  party(w).filter((o) => o.id !== w.crawl?.hacker?.id);

/** A crawl site, or a raider camp walked as one. */
export function crawlSite(ctx: WastesContext, id: string): CrawlSite {
  const site = ctx.crawl.sites.find((s) => s.id === id);
  if (site) return site;
  return hideoutSite((findHideout(ctx, id) as NonNullable<ReturnType<typeof findHideout>>).hideout);
}

/** The site a crawl is in, if it stands on the crew's hex (a loaded file's check), or null. */
export function siteUnderfoot(ctx: WastesContext, w: WastesWorld, crawl: Crawl): CrawlSite | null {
  if (crawl.raid) {
    const found = findHideout(ctx, crawl.site);
    const there =
      found?.map.id === w.map &&
      crawl.raid.hideout === crawl.site &&
      found.hideout.col === w.position.col &&
      found.hideout.row === w.position.row;
    return there ? hideoutSite(found.hideout) : null;
  }
  const site = ctx.crawl.sites.find((s) => s.id === crawl.site);
  return site && viewOf(ctx.content, w.map).site(w.position)?.crawl === site.id ? site : null;
}

/** Which stocking of the site this is: authored sites and raider camps never restock. */
export const epochOf = (ctx: WastesContext, w: WastesWorld, site: CrawlSite): number =>
  site.profile && !findHideout(ctx, site.id) ? restockEpoch(w.day, ctx.crawl.rules.restockDays) : 0;

/** The site's levels: as written, or generated for this stocking. */
export function levelsOf(ctx: WastesContext, w: WastesWorld, site: CrawlSite): CrawlLevel[] {
  if (!site.profile) return site.levels;
  // A beaten boss stays dead through every restock.
  const stands = (f: CrawlFeature) => f.kind !== 'boss' || !w.ladder.beaten.includes(f.rung);
  return generateLevels(site, site.profile, `${w.stockSeed}:${epochOf(ctx, w, site)}`).map((l) => ({
    ...l,
    features: l.features.filter(stands),
  }));
}

/** A level's map; every level is checked (crawl-check.ts) or generated valid. */
export const mapOf = (level: CrawlLevel): LevelMap =>
  (parseLevelMap(level.rows) as { ok: true; map: LevelMap }).map;

/** The site's state, started fresh for a new stocking. */
export function siteState(ctx: WastesContext, w: WastesWorld, site: CrawlSite): SiteState {
  const epoch = epochOf(ctx, w, site);
  const old = w.sites[site.id];
  const state =
    old?.epoch === epoch
      ? old
      : { epoch, done: [], unlocked: [], spotted: [], cleared: false, net: emptyNet() };
  w.sites = { ...w.sites, [site.id]: state };
  return state;
}

export const featureKey = (level: number, f: CrawlFeature) =>
  `${level}:${f.at.x},${f.at.y}:${f.kind}`;

/** A door's key, the same from either side. */
export function lockKey(level: number, at: Cell, side: Facing): string {
  if (side === 'w') return `${level}:${at.x - 1},${at.y}:e`;
  if (side === 'n') return `${level}:${at.x},${at.y - 1}:s`;
  return `${level}:${at.x},${at.y}:${side}`;
}

export interface Here {
  site: CrawlSite;
  levels: CrawlLevel[];
  level: CrawlLevel;
  map: LevelMap;
  state: SiteState;
  crawl: Crawl;
}

/** Where the crew is inside a site. */
export function here(ctx: WastesContext, w: WastesWorld): Here {
  const crawl = w.crawl as Crawl;
  const site = crawlSite(ctx, crawl.site);
  const levels = levelsOf(ctx, w, site);
  const level = levels[crawl.level] as CrawlLevel;
  return { site, levels, level, map: mapOf(level), state: siteState(ctx, w, site), crawl };
}

/** The stairs on a square: the first level's stairs up are the way out to the rig. */
export function stairsAt(h: Here, at: Cell): 'out' | 'up' | 'down' | null {
  const kind = h.map.cell(at);
  if (kind === 'up') return h.crawl.level === 0 ? 'out' : 'up';
  return kind === 'down' ? 'down' : null;
}

/** The features on a square that haven't been dealt with yet. */
export function liveAt(h: Here, at: Cell): CrawlFeature[] {
  return h.level.features.filter(
    (f) =>
      f.at.x === at.x && f.at.y === at.y && !h.state.done.includes(featureKey(h.crawl.level, f)),
  );
}

/** The squares in a straight, open line from a square, out to the sight range, each way. */
export function inSight(h: Here, from: Cell, range: number): Cell[] {
  const out: Cell[] = [from];
  for (const f of FACINGS) {
    let c = from;
    for (let i = 0; i < range && h.map.edge(c, f) === 'open'; i++) {
      c = ahead(c, f);
      out.push(c);
    }
  }
  return out;
}
