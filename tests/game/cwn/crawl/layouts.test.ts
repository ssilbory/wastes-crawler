import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { loadCrawl, loadWastes } from '../../../../src/data/cwn.ts';
import type {
  CrawlFeature,
  CrawlLevel,
  CrawlSite,
} from '../../../../src/data/schemas/cwn/index.ts';
import { drawnLevels, generateLevels } from '../../../../src/game/cwn/crawl/generate.ts';
import { hideoutSite } from '../../../../src/game/cwn/crawl/hideout-site.ts';
import { nth } from '../combat/helpers.ts';

/** What a feature is, by id, and who waits there if asked: they may change without moving anything. */
function named(f: CrawlFeature, foes: boolean): string {
  if (f.kind === 'foes') return foes ? f.foes.id : '';
  if (f.kind === 'trap') return f.trap;
  if (f.kind === 'sentry') return f.sentry;
  if (f.kind === 'boss') return f.rung;
  return f.kind === 'safe' ? String(f.difficulty) : '';
}

const drawn = (foes: boolean) => (l: CrawlLevel) => [
  ...l.rows,
  ...l.features.map((f) => `${f.kind} ${f.at.x},${f.at.y} ${named(f, foes)}`),
  ...l.locks.map((k) => `lock ${k.at.x},${k.at.y} ${k.side} ${k.difficulty}`),
];

const SEEDS = ['1:0', '1:1', '7:0', '42:3', '99:12', 'abc:0'];

/** One mark for a site's levels over every seed, the foes it draws and drops with the rest. */
function mark(site: CrawlSite, foes: boolean): string {
  const profile = { ...(site.profile as NonNullable<CrawlSite['profile']>) };
  delete profile.keep;
  const text = SEEDS.flatMap((seed) => generateLevels(site, profile, seed).flatMap(drawn(foes)));
  return createHash('sha256').update(text.join('\n')).digest('hex').slice(0, 12);
}

const marks = (sites: readonly CrawlSite[], foes: boolean) =>
  Object.fromEntries(sites.map((s) => [s.id, mark(s, foes)]));

// Saves keep what's done in a site by its square, so a changed layout would lose a crew's place.
describe('generated layouts', () => {
  it('stay the same for every generated site', () => {
    expect(
      marks(
        loadCrawl().sites.filter((s) => s.profile),
        false,
      ),
    ).toEqual({
      'arcology-annex': 'f08d8293da32',
      'charnel-mall': 'd8d502b46426',
      'dragon-roost': 'fc1c506e91b2',
      'orc-hold': '0c35482ac06c',
      'saint-agnes': '8c81ac871f7d',
      'the-heap': 'ac1baba6c577',
      'the-silo': 'ded88aa0ea9b',
      'transit-hub': '3aa753501714',
      'troll-bridge': '4d97118c3e78',
      'vr-farm': '4a176d812911',
    });
  });

  it('stay the same for every raider camp', () => {
    expect(
      marks(
        loadWastes().maps.flatMap((m) => m.hideouts.map(hideoutSite)),
        true,
      ),
    ).toEqual({
      'ashgrin-camp': '238f860b459c',
      'black-banner-camp': '611290fca5d7',
      'bloodtusk-camp': '740c4616861c',
      'bone-choir-camp': '05fb67e0509b',
      'chrome-jackals-camp': '6345257d571b',
      'dust-wolves-camp': '0a4030336e80',
      'emberhide-camp': '1d6bd5b1ed10',
      'gutter-kings-lot': '8fb99f8c0fad',
      'hollow-kin-camp': '9f2cadcc1a25',
      'mallrats-hideout': 'a47b6d7e1ecb',
      'mire-raiders-camp': 'a9feb9f4711d',
      'pale-riders-camp': '620f9e871145',
      'rotfang-camp': 'd53b228fd290',
      'rust-saints-yard': 'df43dc2c5c1e',
      'saltmen-fort': '1c7f5b0efef8',
      'saltskull-camp': '9a1d29b66e77',
      'scrapjaw-camp': '23e563fadc64',
      'splitjaw-camp': 'a599e2e05d61',
    });
  });
});

describe('drawn levels', () => {
  const heap = nth(loadCrawl().sites, 0);
  const profile = heap.profile as NonNullable<CrawlSite['profile']>;
  const draw = (seed: string, site = heap, p = profile) => drawnLevels(site, p, seed);

  it('are drawn once for a profile, site, and seed', () => {
    const first = draw('1:0');
    expect(first).toEqual(generateLevels(heap, profile, '1:0'));
    expect(draw('1:0')).toBe(first);
    expect(draw('1:1')).not.toEqual(first);
    expect(draw('1:0', { ...heap, id: 'other' })).not.toEqual(first);
    expect(draw('1:0', { ...heap, name: 'Other' })[0]?.name).toBe('Other, level 1');
    const fewer = draw('1:0', heap, { ...profile, foes: 0 });
    expect(fewer[0]?.features.some((f) => f.kind === 'foes')).toBe(false);
  });

  it('forget the oldest seeds, and come out the same drawn again', () => {
    const first = draw('old');
    for (const seed of ['a', 'b', 'c', 'd']) draw(seed);
    const again = draw('old');
    expect(again).not.toBe(first);
    expect(again).toEqual(first);
  });

  it('can’t be changed by anyone who reads them', () => {
    const level = nth(draw('1:0'), 0);
    const feature = nth(level.features, 0);
    const lock = nth(level.locks, 0);
    for (const change of [
      () => level.rows.push(''),
      () => level.features.pop(),
      () => level.locks.pop(),
      () => (level.name = ''),
      () => (feature.at.x = 9),
      () => (feature.kind = 'camera'),
      () => (lock.at.x = 9),
      () => (lock.difficulty = 2),
    ])
      expect(change).toThrow(TypeError);
  });

  it('are found again for a raider camp, whose site is made from its hideout', () => {
    const camp = nth(nth(loadWastes().maps, 0).hideouts, 0);
    const levels = () => {
      const site = hideoutSite(camp);
      return drawnLevels(site, site.profile as NonNullable<CrawlSite['profile']>, '1:0');
    };
    expect(levels()).toBe(levels());
  });
});
