// A raider camp as a crawl site: one level, laid out once (rules-adaptation.md, Raider camps).
import type { CrawlSite, Hideout, WastesMap } from '../../../data/schemas/cwn/index.ts';
import type { WastesContext } from '../wastes/world.ts';

/** A hideout by id, with the map it's on, or null. */
export function findHideout(
  ctx: WastesContext,
  id: string,
): { hideout: Hideout; map: WastesMap } | null {
  for (const map of ctx.content.maps) {
    const hideout = map.hideouts.find((h) => h.id === id);
    if (hideout) return { hideout, map };
  }
  return null;
}

const sites = new WeakMap<Hideout, CrawlSite>();

/**
 * The crawl site a hideout is walked as: its foes sleep in the bunks and walk the patrols. A camp
 * keeps one site, so its drawn level is found again by its profile (generate.ts).
 */
export function hideoutSite(h: Hideout): CrawlSite {
  const site: CrawlSite = sites.get(h) ?? {
    id: h.id,
    name: h.name,
    kind: 'stronghold',
    levels: [],
    profile: { ...h.layout, levels: 1, groups: [h.foes], vehicle: true },
    wanderers: [h.foes],
    ...(h.view && { view: h.view }),
  };
  sites.set(h, site);
  return site;
}
