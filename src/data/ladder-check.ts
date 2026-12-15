// Problems with each world's boss ladder (data/content/chrome/ladder.json and magic-world.json):
// bosses, guards, and cores that don't exist, rungs whose site is in the other world or doesn't
// hold their boss exactly once, and sites hidden behind rungs their own world doesn't have.
import type { CrawlContent, CwnData, LadderContent, WastesContent } from './schemas/cwn/index.ts';

export function ladderProblems(
  cwn: CwnData,
  w: WastesContent,
  c: CrawlContent,
  l: LadderContent,
): string[] {
  const problems: string[] = [];
  const magic = l.magic?.rungs ?? [];
  const ids = new Set<string>();
  for (const r of [...l.rungs, ...magic]) {
    const at = `rungs/${r.id}`;
    if (ids.has(r.id)) problems.push(`${at}: the id is taken`);
    ids.add(r.id);
    if ((r.boss === null) === (r.core === null)) problems.push(`${at}: give a boss or a core`);
    if (r.boss && !cwn.npcs.some((n) => n.id === r.boss?.npc))
      problems.push(`${at}: unknown npc ${r.boss.npc}`);
    if (r.core && !c.sentries.some((s) => s.id === r.core))
      problems.push(`${at}: unknown core ${r.core}`);
    const known =
      r.guards.kind === 'npc'
        ? cwn.npcs.some((n) => n.id === r.guards.id)
        : w.machines.some((m) => m.id === r.guards.id);
    if (!known) problems.push(`${at}: unknown guards ${r.guards.id}`);
    const site = c.sites.find((s) => s.id === r.site);
    const bosses = (site?.levels ?? []).flatMap((lv) =>
      lv.features.filter((f) => f.kind === 'boss' && f.rung === r.id),
    );
    if (bosses.length !== 1) problems.push(`${at}: site ${r.site} must hold the boss once`);
    const other = w.maps.filter((m) => w.magicMaps.includes(m.id) !== magic.includes(r));
    if (other.some((m) => m.sites.some((s) => s.crawl === r.site)))
      problems.push(`${at}: site ${r.site} is in the other world`);
  }
  for (const site of c.sites)
    for (const lv of site.levels)
      for (const f of lv.features)
        if (f.kind === 'boss' && !ids.has(f.rung))
          problems.push(`sites/${site.id}: unknown rung ${f.rung}`);
  for (const m of w.maps) {
    const rungs = w.magicMaps.includes(m.id) ? magic : l.rungs;
    for (const s of m.sites)
      if (s.hiddenUntil !== undefined && !rungs.some((r) => r.id === s.hiddenUntil))
        problems.push(`${m.id}: ${s.name} waits on unknown rung ${s.hiddenUntil}`);
  }
  return problems;
}
