import { describe, expect, it } from 'vitest';
import type { CrawlLevel, CrawlSite, WastesWorld } from '../../../../src/data/schemas/cwn/index.ts';
import { drawnLevels, generateLevels } from '../../../../src/game/cwn/crawl/generate.ts';
import {
  crawlSite,
  featureKey,
  here,
  levelsOf,
  siteState,
} from '../../../../src/game/cwn/crawl/levels.ts';
import { enterSite, stepCrew } from '../../../../src/game/cwn/crawl/walk.ts';
import { takeJob } from '../../../../src/game/cwn/jobs/board.ts';
import { readWastesSlot, wastesWorldText } from '../../../../src/game/cwn/wastes/save.ts';
import { ahead } from '../../../../src/rules/grid.ts';
import { at, crew } from '../jobs/helpers.ts';
import { s } from '../net/helpers.ts';
import { crawl, ctx } from '../wastes/helpers.ts';
import { crawlOf, featuresOf, raiding } from './raid-helpers.ts';

type Profile = NonNullable<CrawlSite['profile']>;
const keeping = crawl.sites.flatMap((site) =>
  site.profile?.keep ? [[site.id, site, site.profile] as const] : [],
);
const foesOf = (l: CrawlLevel): CrawlLevel['features'] =>
  l.features.filter((f) => f.kind === 'foes');
const AGNES = 'saint-agnes';

/** A crew inside a site as a save from before `keep` left it: with these of the old foes beaten. */
function returned(id: string, beaten: (key: string, level: number) => boolean): WastesWorld {
  const w = at(crew(), 'cul-de-sac-seven');
  takeJob(ctx, w, s(), 'saint-agnes-clear');
  at(w, id);
  w.ladder.beaten = ['razor'];
  const site = crawlSite(ctx, id);
  const before = { ...(site.profile as Profile) };
  delete before.keep;
  const old = site.profile ? generateLevels(site, before, `${w.stockSeed}:0`) : site.levels;
  siteState(ctx, w, site).done = old
    .flatMap((l, i) =>
      l.features
        .filter((f) => f.kind === 'foes' || f.kind === 'sentry')
        .map((f) => [featureKey(i, f), i] as const),
    )
    .filter(([key, i]) => beaten(key, i))
    .map(([key]) => key);
  const slot = readWastesSlot(wastesWorldText(w));
  if (slot.kind !== 'world') throw new Error('the save didn’t load');
  enterSite(ctx, slot.world);
  return slot.world;
}
const stepIn = (w: WastesWorld) => stepCrew(ctx, w, s(), 'forward');
const waiting = (w: WastesWorld) =>
  levelsOf(ctx, w, crawlSite(ctx, crawlOf(w).site)).flatMap((l, i) =>
    foesOf(l)
      .map((f) => featureKey(i, f))
      .filter((key) => !here(ctx, w).state.done.includes(key)),
  );

describe('a site that keeps some of its foes', () => {
  it.each(keeping)('%s drops the rest, and moves nothing else', (_id, site, profile) => {
    const { keep, ...all } = profile;
    for (const seed of ['1:0', '2:0', '7:1', '42:3', 'abc:0']) {
      const before = generateLevels(site, all, seed);
      const now = generateLevels(site, profile, seed);
      expect(now).toEqual(
        before.map((l) => ({
          ...l,
          features: l.features.filter((f) => !foesOf(l).slice(keep).includes(f)),
        })),
      );
      for (const l of now) expect(foesOf(l)).toHaveLength(keep as number);
      expect(drawnLevels(site, profile, seed)).toEqual(now);
    }
  });

  it('is every generated site, and no raider camp', () => {
    expect(keeping).toHaveLength(crawl.sites.filter((x) => x.profile).length);
    for (const m of ctx.content.maps)
      for (const h of m.hideouts) expect(h.layout).not.toHaveProperty('keep');
  });

  it('keeps a half-explored save’s place, with fewer foes left', () => {
    const w = returned(AGNES, (_, level) => level === 0);
    const kept = levelsOf(ctx, w, crawlSite(ctx, AGNES));
    expect(waiting(w)).toEqual(foesOf(kept[1] as CrawlLevel).map((f) => featureKey(1, f)));
    expect(here(ctx, w).state.cleared).toBe(false);
    stepIn(w);
    expect(here(ctx, w).state.cleared).toBe(false);
  });

  it('keeps a half-explored hand-written site’s place, on the same squares', () => {
    const w = returned('the-kennel', (_, level) => level === 0);
    expect(waiting(w)).toEqual(['1:2,1:foes']);
  });
});

describe('a site whose only foes left were dropped', () => {
  it('is cleared on the crew’s next step: the experience once, and its job done', () => {
    const w = returned(AGNES, () => true);
    const h = here(ctx, w);
    expect(h.state.cleared).toBe(false);
    const keys = h.levels.flatMap((l, i) => foesOf(l).map((f) => featureKey(i, f)));
    h.state.done = h.state.done.filter((k) => !k.endsWith(':foes') || keys.includes(k));
    const xp = w.crew.map((o) => o.xp);
    expect(w.quests['saint-agnes-clear']?.status).toBe('active');
    stepIn(w);
    expect(here(ctx, w).state.cleared).toBe(true);
    expect(w.crew.map((o, i) => o.xp - (xp[i] as number))).toEqual([1, 1]);
    expect(w.quests['saint-agnes-clear']?.status).toBe('ready');
    const { at: from, facing } = crawlOf(w);
    crawlOf(w).at = ahead(
      from,
      facing === 'n' ? 's' : facing === 's' ? 'n' : facing === 'e' ? 'w' : 'e',
    );
    stepIn(w);
    expect(w.crew.map((o, i) => o.xp - (xp[i] as number))).toEqual([1, 1]);
  });

  it('is never a raider camp, whose fall pays its own way', () => {
    const w = raiding();
    const h = here(ctx, w);
    h.state.done = h.level.features.map((f) => featureKey(0, f));
    const xp = w.crew.map((o) => o.xp);
    stepIn(w);
    expect(h.state.cleared).toBe(false);
    expect(w.crew.map((o) => o.xp)).toEqual(xp);
    expect(featuresOf(w, 'foes').length).toBeGreaterThan(0);
  });
});
