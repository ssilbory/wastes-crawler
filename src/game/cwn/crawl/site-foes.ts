// Who waits and wanders in a crawl site (Sam's calls, docs/rules-adaptation.md, Chrome Wastes:
// Crawl fights, Mixed groups): one line of the site's own, sized to those walking it.
import type {
  CrawlLine,
  CrawlSite,
  WastesEncounter,
  WastesWorld,
} from '../../../data/schemas/cwn/index.ts';
import { weightedPick } from '../../../rules/cwn/wastes.ts';
import type { Rng } from '../../../rules/rng.ts';
import { groupParts, rollGroup } from '../wastes/groups.ts';
import type { WastesContext } from '../wastes/world.ts';
import { walkers, type Crawl } from './levels.ts';

/** A line's own foe, without the group it brings. */
function alone(line: CrawlLine): WastesEncounter {
  const { kind, id, count, weight, bullets, scrap, fuel } = line;
  return { kind, id, count, weight, bullets, scrap, fuel };
}

/** A fight against a line's foes, sized to the walkers: placed ones by their key, or wanderers. */
export function foesFight(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  line: CrawlLine,
  key: string | null,
): NonNullable<Crawl['fight']> {
  const n = rollGroup(ctx, w, line, walkers(w).length, rng);
  const [, ...others] = groupParts(line, n);
  const also = others.map(({ e, count }) => ({ foes: { ...e, weight: line.weight }, count }));
  return {
    key,
    foes: alone(line),
    sentry: null,
    rung: null,
    count: n.count,
    ...(also.length > 0 && { also }),
    ...(line.leads && { leads: line.leads }),
  };
}

/** The site's wanderers come for the crew, a line picked by weight. */
export function bringWanderers(
  ctx: WastesContext,
  w: WastesWorld,
  rng: Rng,
  site: CrawlSite,
): void {
  const line = site.wanderers[
    weightedPick(
      rng,
      site.wanderers.map((e) => e.weight),
    )
  ] as CrawlLine;
  (w.crawl as Crawl).fight = foesFight(ctx, w, rng, line, null);
}
