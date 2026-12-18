// Problems with the raider camps on the wastes' maps (docs/rules-adaptation.md, Chrome Wastes:
// Raider camps): three a map, each on open ground of its own, held by foes who can be snuck past,
// with a real vehicle, known traps and goods, and loot worth at least twice what its lead costs.
import { foeProblems, lootProblems } from './crawl-check.ts';
import type { Dice } from './schemas/common.ts';
import type { CrawlContent, CrawlLoot, CwnData, WastesContent } from './schemas/cwn/index.ts';

/** Hideouts on each map. */
export const HIDEOUTS_A_MAP = 3;

const average = (d: Dice | null): number =>
  d ? Math.max(0, (d.count * (d.sides + 1)) / 2 + d.modifier) : 0;

/**
 * What a camp's loot is worth on average in dollars: bullets, scrap, and fuel at their worth, and
 * goods at what a trade post pays for them. Components and cyber have no price, so count nothing.
 */
export function lootWorth(cwn: CwnData, w: WastesContent, loot: CrawlLoot): number {
  const lists = { weapon: cwn.weapons, armor: cwn.armor, gear: cwn.gear };
  const goods = loot.items.reduce((sum, i) => {
    const cost = (lists[i.kind] as readonly { id: string; cost: number }[]).find(
      (x) => x.id === i.id,
    )?.cost;
    return sum + ((cost ?? 0) * w.market.sellPercent) / 100 / i.odds;
  }, 0);
  return (
    average(loot.bullets) * w.currency.bullet +
    average(loot.scrap) * w.currency.scrap +
    average(loot.fuel) * w.fuel.unitPrice +
    goods
  );
}

export function hideoutProblems(cwn: CwnData, w: WastesContent, c: CrawlContent): string[] {
  const problems: string[] = [];
  const taken = new Set(c.sites.map((s) => s.id));
  const traps = new Set(c.traps.map((t) => t.id));
  const sentries = new Set(c.sentries.map((s) => s.id));
  const glyphs = new Map(w.terrains.map((t) => [t.glyph, t.passable]));
  for (const m of w.maps) {
    if (m.hideouts.length !== HIDEOUTS_A_MAP)
      problems.push(`${m.id}: ${m.hideouts.length} hideouts, not ${HIDEOUTS_A_MAP}`);
    const places = [...m.sites, ...m.exits];
    for (const h of m.hideouts) {
      const at = `${m.id}/${h.id}`;
      if (taken.has(h.id)) problems.push(`${at}: the id is taken`);
      taken.add(h.id);
      const glyph = m.terrain[h.row]?.[h.col];
      if (glyph === undefined || glyphs.get(glyph) !== true)
        problems.push(`${at}: off the map or on impassable land`);
      if (places.some((p) => p.col === h.col && p.row === h.row))
        problems.push(`${at}: on a site or an exit`);
      if (m.hideouts.some((o) => o !== h && o.col === h.col && o.row === h.row))
        problems.push(`${at}: shares its hex`);
      problems.push(...foeProblems(cwn, w, at, h.foes));
      if (h.foes.kind === 'machine') problems.push(`${at}: machines can't be snuck past`);
      if (!cwn.vehicles.some((v) => v.id === h.vehicle))
        problems.push(`${at}: unknown vehicle ${h.vehicle}`);
      for (const t of h.layout.trapKinds)
        if (!traps.has(t)) problems.push(`${at}: unknown trap ${t}`);
      for (const t of h.layout.sentryKinds)
        if (!sentries.has(t)) problems.push(`${at}: unknown sentry ${t}`);
      for (const loot of [h.layout.loot, h.layout.safeLoot, h.loot])
        problems.push(...lootProblems(cwn, at, loot));
      const lead = Math.ceil((h.lead * (100 + m.markup)) / 100);
      if (lootWorth(cwn, w, h.loot) < 2 * lead)
        problems.push(`${at}: loot worth less than twice the $${lead} lead`);
    }
  }
  return problems;
}
