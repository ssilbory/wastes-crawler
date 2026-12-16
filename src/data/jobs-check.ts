// Problems with the Chrome Wastes' jobs (data/content/chrome/jobs.json and magic-world.json):
// givers, targets, and prerequisites that don't exist or lie in the other world, where the crew
// can't go; and pay a job can't give (docs/rules-adaptation.md, Chrome Wastes: Jobs).
import { linkErrors, needsItself } from './quest-graph-check.ts';
import type {
  CrawlContent,
  CwnData,
  Job,
  JobObjective,
  JobsContent,
  LadderContent,
  NetworkContent,
  WastesContent,
  WastesMap,
  WastesSite,
} from './schemas/cwn/index.ts';

export interface JobWorld {
  wastes: WastesContent;
  crawl: CrawlContent;
  networks: NetworkContent;
  ladder: LadderContent;
  /** For the stat lines of those escorted. */
  npcs: CwnData['npcs'];
}

interface Place {
  site: WastesSite;
  map: WastesMap;
  magic: boolean;
}

/** Every site on either world's maps. */
const placesOf = (w: WastesContent): Place[] =>
  w.maps.flatMap((m) =>
    m.sites.map((site) => ({ site, map: m, magic: w.magicMaps.includes(m.id) })),
  );

/** What's wrong with bringing someone from a settlement to another, as a job's `nth` step. */
function escortProblem(
  c: JobWorld,
  o: Extract<JobObjective, { kind: 'escort' }>,
  home: Place,
  to: Place | undefined,
  nth: number,
): string | null {
  if (nth > 0) return 'only the first step can be an escort';
  if (!c.npcs.some((n) => n.id === o.npc)) return `unknown npc ${o.npc}`;
  if (!to || to.site.kind === 'crawl') return `${o.to} is no settlement in its world`;
  if (to.site.id === home.site.id) return `${o.name} is already there`;
  const near = to.map.id === home.map.id || home.map.exits.some((e) => e.to.map === to.map.id);
  return near ? null : `${o.to} is farther than the next map`;
}

/** What's wrong with a job's `nth` step, offered at a settlement. */
function stepProblem(c: JobWorld, o: JobObjective, home: Place, nth: number): string | null {
  const places = placesOf(c.wastes).filter((p) => p.magic === home.magic);
  if (o.kind === 'kill') {
    const rungs = (home.magic ? c.ladder.magic : c.ladder).rungs;
    return rungs.some((r) => r.id === o.rung) ? null : `unknown rung ${o.rung}`;
  }
  if (o.kind === 'escort')
    return escortProblem(
      c,
      o,
      home,
      places.find((p) => p.site.id === o.to),
      nth,
    );
  if (o.kind === 'deliver') {
    const to = places.find((p) => p.site.id === o.to)?.site;
    if (!to || to.kind === 'crawl') return `${o.to} is no settlement in its world`;
    return to.id === home.site.id ? 'the cargo is already there' : null;
  }
  if (!places.some((p) => p.site.crawl === o.site))
    return `${o.site} is no crawl site in its world`;
  if (o.kind === 'clear') return null;
  if (o.item === null && !c.networks.networks.some((n) => n.site === o.site))
    return `${o.site} has no network`;
  // An authored site never restocks, so its caches and datafiles may be gone for good.
  return c.crawl.sites.find((s) => s.id === o.site)?.profile
    ? null
    : `${o.site} never restocks, so what the job wants could run out`;
}

/** What's wrong with a job's pay. */
function payProblems(q: Job, credits: boolean): string[] {
  const r = q.reward;
  const last = q.objectives.at(-1);
  const fought = q.objectives.some((o) => o.kind === 'kill' || o.kind === 'clear');
  const more = r.bullets + r.scrap + r.credits + r.xp > 0;
  return [
    ...(fought && r.xp > 0 ? ['the ladder already pays its experience'] : []),
    ...((r.credits > 0 || r.fileValue) && !credits ? ['its payer takes no credits'] : []),
    ...(r.atOnce && (last?.kind !== 'kill' || r.credits > 0 || r.unlock)
      ? ['only a kill pays at once, in bullets and scrap']
      : []),
    ...(r.fileValue && (last?.kind !== 'fetch' || last.item !== null || more)
      ? ['a datafile’s worth is the whole pay for fetching it']
      : []),
  ];
}

export function jobProblems(c: JobWorld, { givers, jobs }: JobsContent): string[] {
  const problems: string[] = [];
  const places = placesOf(c.wastes);
  const homes = new Map<string, Place>();
  for (const g of givers) {
    const home = places.find((p) => p.site.id === g.site && p.site.kind !== 'crawl');
    if (homes.has(g.id)) problems.push(`givers/${g.id}: the id is taken`);
    if (home) homes.set(g.id, home);
    else problems.push(`givers/${g.id}: unknown settlement ${g.site}`);
  }
  const taken = new Set<string>();
  for (const q of jobs) {
    const at = `jobs/${q.id}`;
    if (taken.has(q.id)) problems.push(`${at}: the id is taken`);
    taken.add(q.id);
    const giver = homes.get(q.giver);
    const payer = homes.get(q.payer ?? q.giver);
    // A prerequisite in the other world could never be met.
    const near = jobs.filter((x) => homes.get(x.giver)?.magic === giver?.magic);
    const quests = new Map(near.map((x) => [x.id, x]));
    problems.push(...linkErrors(at, q, new Set(homes.keys()), quests));
    if (needsItself(q.id, quests)) problems.push(`${at}: needs itself`);
    for (const id of q.prerequisites.quests)
      if (quests.get(id)?.objectives.some((o) => o.kind === 'escort'))
        problems.push(`${at}: waits on ${id}, which can fail for good`);
    if (!giver || !payer) continue;
    if (giver.magic !== payer.magic) problems.push(`${at}: its payer is in the other world`);
    for (const [i, o] of q.objectives.entries()) {
      const wrong = stepProblem(c, o, giver, i);
      if (wrong) problems.push(`${at}: step ${i + 1}: ${wrong}`);
    }
    problems.push(...payProblems(q, payer.site.services.credits).map((p) => `${at}: ${p}`));
  }
  return problems;
}
