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

/** The crawl site a hideout is walked as: its foes sleep in the bunks and walk the patrols. */
export const hideoutSite = (h: Hideout): CrawlSite => ({
  id: h.id,
  name: h.name,
  kind: 'stronghold',
  levels: [],
  profile: { ...h.layout, levels: 1, groups: [h.foes], vehicle: true },
  wanderers: [h.foes],
  ...(h.view && { view: h.view }),
});
