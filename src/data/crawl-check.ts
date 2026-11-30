// Problems with data/content/chrome/crawl.json and the crawl sites on the wastes' maps: levels
// that don't parse or don't connect, stairs that lead nowhere, locks without their `l` edges, and
// names of foes, traps, sentries, and goods that don't exist.
import { parseLevelMap, type LevelMap } from './dungeon-map.ts';
import type {
  CrawlContent,
  CrawlLevel,
  CrawlLoot,
  CwnData,
  WastesContent,
  WastesEncounter,
} from './schemas/cwn/index.ts';
import type { Cell, Facing } from './schemas/index.ts';
import { foeKnown } from './cwn-check.ts';

const STEP: Record<Facing, [number, number]> = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
const FACINGS: Facing[] = ['n', 'e', 's', 'w'];

const cellsOf = (m: LevelMap): Cell[] =>
  Array.from({ length: m.width * m.height }, (_, i) => ({
    x: i % m.width,
    y: Math.floor(i / m.width),
  }));

/** The cells reachable from a start through anything but walls (locked doors open in time). */
export function reachable(m: LevelMap, from: Cell): Set<string> {
  const seen = new Set([`${from.x},${from.y}`]);
  const queue = [from];
  for (let c = queue.shift(); c; c = queue.shift()) {
    for (const f of FACINGS) {
      const [dx, dy] = STEP[f];
      const next = { x: c.x + dx, y: c.y + dy };
      const key = `${next.x},${next.y}`;
      if (m.edge(c, f) !== 'wall' && m.inBounds(next) && !seen.has(key)) {
        seen.add(key);
        queue.push(next);
      }
    }
  }
  return seen;
}

/** Problems with one level, which is the `index`th of `count` (the first leads out by its `<`). */
export function crawlLevelProblems(
  where: string,
  level: CrawlLevel,
  index: number,
  count: number,
): string[] {
  const parsed = parseLevelMap(level.rows);
  if (!parsed.ok) return parsed.errors.map((e) => `${where}: ${e}`);
  const m = parsed.map;
  const problems: string[] = [];
  const cells = cellsOf(m);
  const ups = cells.filter((c) => m.cell(c) === 'up');
  const downs = cells.filter((c) => m.cell(c) === 'down');
  if (ups.length !== 1) problems.push(`${where}: needs one way up (<)`);
  if (downs.length !== (index < count - 1 ? 1 : 0))
    problems.push(`${where}: needs ${index < count - 1 ? 'one way down (>)' : 'no way down'}`);
  const start = ups[0];
  if (start && reachable(m, start).size !== cells.length)
    problems.push(`${where}: not every square can be reached`);
  for (const f of level.features) {
    if (!m.inBounds(f.at))
      problems.push(`${where}: ${f.kind} at ${f.at.x},${f.at.y} is off the level`);
  }
  for (const l of level.locks) {
    if (!m.inBounds(l.at) || !m.locked(l.at, l.side))
      problems.push(`${where}: no locked door at ${l.at.x},${l.at.y} ${l.side}`);
  }
  const listed = level.locks.length;
  const edges = cells.reduce(
    (n, c) => n + (['e', 's'] as const).filter((s) => m.locked(c, s)).length,
    0,
  );
  if (edges !== listed) problems.push(`${where}: ${edges} locked doors but ${listed} locks listed`);
  return problems;
}

function lootProblems(cwn: CwnData, where: string, loot: CrawlLoot): string[] {
  const lists = { weapon: cwn.weapons, armor: cwn.armor, gear: cwn.gear };
  return [
    ...loot.items
      .filter((i) => !(lists[i.kind] as readonly { id: string }[]).some((x) => x.id === i.id))
      .map((i) => `${where}: unknown ${i.kind} ${i.id}`),
    ...loot.implants
      .filter((i) => !cwn.cyberware.some((x) => x.id === i.id))
      .map((i) => `${where}: unknown cyber ${i.id}`),
  ];
}

function foeProblems(cwn: CwnData, w: WastesContent, where: string, e: WastesEncounter): string[] {
  const known = foeKnown(cwn, w, e);
  return [
    ...(known ? [] : [`${where}: unknown ${e.kind} ${e.id}`]),
    ...(e.ride ? [`${where}: foes inside don't ride`] : []),
  ];
}

export function crawlProblems(cwn: CwnData, w: WastesContent, c: CrawlContent): string[] {
  const problems: string[] = [];
  const traps = new Set(c.traps.map((t) => t.id));
  const sentries = new Set(c.sentries.map((s) => s.id));
  for (const s of c.sentries)
    if (!cwn.weapons.some((x) => x.id === s.weapon))
      problems.push(`sentries/${s.id}: unknown weapon ${s.weapon}`);
  for (const site of c.sites) {
    const at = `sites/${site.id}`;
    if (site.levels.length > 0 === (site.profile !== null))
      problems.push(`${at}: give either levels or a profile`);
    site.wanderers.forEach((e) => problems.push(...foeProblems(cwn, w, `${at} wanderers`, e)));
    site.levels.forEach((l, i) => {
      const where = `${at}/${l.id}`;
      problems.push(...crawlLevelProblems(where, l, i, site.levels.length));
      for (const f of l.features) {
        if (f.kind === 'trap' && !traps.has(f.trap))
          problems.push(`${where}: unknown trap ${f.trap}`);
        if (f.kind === 'sentry' && !sentries.has(f.sentry))
          problems.push(`${where}: unknown sentry ${f.sentry}`);
        if (f.kind === 'foes') problems.push(...foeProblems(cwn, w, where, f.foes));
        if (f.kind === 'cache' || f.kind === 'safe')
          problems.push(...lootProblems(cwn, where, f.loot));
      }
    });
    const p = site.profile;
    if (p) {
      p.groups.forEach((e) => problems.push(...foeProblems(cwn, w, `${at} groups`, e)));
      for (const t of p.trapKinds) if (!traps.has(t)) problems.push(`${at}: unknown trap ${t}`);
      for (const t of p.sentryKinds)
        if (!sentries.has(t)) problems.push(`${at}: unknown sentry ${t}`);
      problems.push(...lootProblems(cwn, at, p.loot), ...lootProblems(cwn, at, p.safeLoot));
    }
  }
  const ids = new Set(c.sites.map((s) => s.id));
  for (const m of w.maps)
    for (const s of m.sites) {
      if ((s.kind === 'crawl') !== (s.crawl !== undefined))
        problems.push(`${m.id}: ${s.name} must be a crawl site with a crawl, or neither`);
      if (s.crawl !== undefined && !ids.has(s.crawl))
        problems.push(`${m.id}: ${s.name} names unknown crawl site ${s.crawl}`);
    }
  return problems;
}
