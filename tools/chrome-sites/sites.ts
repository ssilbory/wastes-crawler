// The crawl sites pnpm chrome:sites sends crews into, the easy maps first, and a fresh crew at the
// door of one.
import type {
  CrawlSite,
  WastesMap,
  WastesSite,
  WastesWorld,
} from '../../src/data/schemas/cwn/index.ts';
import { enterSite } from '../../src/game/cwn/crawl/walk.ts';
import { ladderOf } from '../../src/game/cwn/wastes/setting.ts';
import type { Rng } from '../../src/rules/rng.ts';
import { createRng } from '../../src/rules/rng.ts';
import { wastesCtx as ctx } from '../../src/ui/chrome/data.ts';
import { crewFor, gameFor, mapsFor, type CrewKind, type CrewPlan } from '../chrome-fights/crews.ts';

export interface Visit {
  crew: 'plain' | 'magic';
  kind: CrewKind;
  map: WastesMap;
  /** Where the site is on the map. */
  place: WastesSite;
  site: CrawlSite;
}

/** Every crawl site a crew of each kind can go to. */
export const VISITS: readonly Visit[] = [false, true].flatMap((magic) =>
  mapsFor(magic).flatMap((map) =>
    map.sites.flatMap((place): Visit[] => {
      const site = ctx.crawl.sites.find((s) => s.id === place.crawl);
      const crew = magic ? 'magic' : 'plain';
      return site ? [{ crew, kind: crewFor(map, magic), map, place, site }] : [];
    }),
  ),
);

/** Goes in, or throws. */
export function goIn(w: WastesWorld): void {
  const why = enterSite(ctx, w);
  if (why) throw new Error(why);
}

/**
 * The crew of the i-th run at the site's door, on day 1, with room for all the fuel they find. The
 * layout comes from the site and the run alone, so every crew walks the same ones.
 */
export function arriveAt(v: Visit, plan: CrewPlan, seed: string, i: number): WastesWorld {
  const w = gameFor(v.kind, plan, i);
  w.map = v.map.id;
  w.position = { col: v.place.col, row: v.place.row };
  const layout: Rng = createRng(`${seed}-layout-${v.site.id}-${i}`);
  w.stockSeed = layout.int(0, 2 ** 31 - 1);
  // A site hidden until a boss falls is on the map once that boss and those before it are beaten.
  const rungs = ladderOf(ctx, w).rungs.map((r) => r.id);
  w.ladder.beaten = rungs.slice(0, rungs.indexOf(v.place.hiddenUntil ?? '') + 1);
  w.rig.fuel = 0;
  w.rig.spare = 0;
  return w;
}
