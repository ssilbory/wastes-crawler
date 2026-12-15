// Problems with each world's boss ladder (data/content/chrome/ladder.json and magic-world.json):
// bosses, guards, and cores that don't exist, rungs whose site is in the other world or doesn't
// hold their boss exactly once, and sites hidden behind rungs their own world doesn't have.
import { foeKnown } from './cwn-check.ts';
import type {
  CrawlContent,
  CrawlSite,
  CwnData,
  LadderContent,
  WastesContent,
} from './schemas/cwn/index.ts';

/** The rungs whose bosses a site holds: on its authored levels, or by its profile. */
const heldIn = (site: CrawlSite | undefined): string[] => [
  ...(site?.levels ?? []).flatMap((lv) =>
    lv.features.flatMap((f) => (f.kind === 'boss' ? [f.rung] : [])),
  ),
  ...(site?.profile?.boss ? [site.profile.boss] : []),
];

export function ladderProblems(
  cwn: CwnData,
  w: WastesContent,
  c: CrawlContent,
  l: LadderContent,
): string[] {
  const problems: string[] = [];
  const magic = l.magic.rungs;
  const ids = new Set<string>();
  for (const r of [...l.rungs, ...magic]) {
    const at = `rungs/${r.id}`;
    if (ids.has(r.id)) problems.push(`${at}: the id is taken`);
    ids.add(r.id);
    if ((r.boss === null) === (r.core === null)) problems.push(`${at}: give a boss or a core`);
    const boss =
      r.boss &&
      ('npc' in r.boss
        ? ({ kind: 'npc', id: r.boss.npc } as const)
        : ({ kind: 'creature', id: r.boss.creature } as const));
    if (boss && !foeKnown(cwn, w, boss)) problems.push(`${at}: unknown ${boss.kind} ${boss.id}`);
    if (r.core && !r.coreName) problems.push(`${at}: its core needs a name`);
    // A core hacked dead gives up one group's leavings (src/game/cwn/net/core.ts).
    if (r.core && r.also) problems.push(`${at}: a core has one kind of guard`);
    if (r.core && !c.sentries.some((s) => s.id === r.core))
      problems.push(`${at}: unknown core ${r.core}`);
    for (const g of [r.guards, ...(r.also ?? [])])
      if (!foeKnown(cwn, w, g)) problems.push(`${at}: unknown guards ${g.id}`);
    const site = c.sites.find((s) => s.id === r.site);
    if (heldIn(site).filter((id) => id === r.id).length !== 1)
      problems.push(`${at}: site ${r.site} must hold the boss once`);
    const other = w.maps.filter((m) => w.magicMaps.includes(m.id) !== magic.includes(r));
    if (other.some((m) => m.sites.some((s) => s.crawl === r.site)))
      problems.push(`${at}: site ${r.site} is in the other world`);
  }
  for (const site of c.sites)
    for (const id of heldIn(site))
      if (!ids.has(id)) problems.push(`sites/${site.id}: unknown rung ${id}`);
  for (const m of w.maps) {
    const rungs = w.magicMaps.includes(m.id) ? magic : l.rungs;
    for (const s of m.sites)
      if (s.hiddenUntil !== undefined && !rungs.some((r) => r.id === s.hiddenUntil))
        problems.push(`${m.id}: ${s.name} waits on unknown rung ${s.hiddenUntil}`);
  }
  return problems;
}
