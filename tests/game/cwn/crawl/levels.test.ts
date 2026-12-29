import { describe, expect, it } from 'vitest';
import { loadCrawl, loadCwnSrd, loadWastes } from '../../../../src/data/cwn.ts';
import { crawlLevelProblems, crawlProblems } from '../../../../src/data/crawl-check.ts';
import type { CrawlContent, CrawlLine } from '../../../../src/data/schemas/cwn/index.ts';
import { generateLevels } from '../../../../src/game/cwn/crawl/generate.ts';
import {
  crawlSite,
  emptyNet,
  levelsOf,
  lockKey,
  siteState,
} from '../../../../src/game/cwn/crawl/levels.ts';
import {
  checksDue,
  eighthsFor,
  restockEpoch,
  trapDamage,
} from '../../../../src/rules/cwn/crawl.ts';
import { nth } from '../combat/helpers.ts';
import { atSite, crawlCtx, testSite } from './helpers.ts';

const crawl = loadCrawl();
const cwn = loadCwnSrd();
const wastes = loadWastes();
const cat = {
  kind: 'creature' as const,
  count: 1,
  bullets: null,
  scrap: null,
  fuel: null,
};

describe('crawl rules (2.1.3, 2.3.0; Sam’s calls)', () => {
  it('counts checks, halves trap damage, turns minutes to eighths, and stocks by the month', () => {
    expect([checksDue(9, 10, 10), checksDue(10, 19, 10), checksDue(5, 35, 10)]).toEqual([1, 0, 3]);
    expect([trapDamage(7, true), trapDamage(7, false)]).toEqual([3, 7]);
    expect([eighthsFor(0, 90), eighthsFor(91, 90)]).toEqual([0, 2]);
    expect([restockEpoch(1, 28), restockEpoch(28, 28), restockEpoch(29, 28)]).toEqual([0, 0, 1]);
  });
});

describe('crawl sites', () => {
  it('ship valid, connected levels, authored and generated', () => {
    expect(crawlProblems(cwn, wastes, crawl)).toEqual([]);
    for (const site of crawl.sites.filter((s) => s.profile))
      for (let seed = 0; seed < 25; seed++) {
        const levels = generateLevels(
          site,
          site.profile as NonNullable<typeof site.profile>,
          String(seed),
        );
        levels.forEach((l, i) => expect(crawlLevelProblems(l.id, l, i, levels.length)).toEqual([]));
      }
  });

  it('restock generated sites each stocking, but keep authored ones', () => {
    const w = atSite();
    const heap = crawlSite(crawlCtx, 'the-heap');
    const first = levelsOf(crawlCtx, w, heap);
    siteState(crawlCtx, w, heap).done.push('x');
    expect(siteState(crawlCtx, w, heap).done).toEqual(['x']);
    w.day = 40;
    expect(levelsOf(crawlCtx, w, heap)).not.toEqual(first);
    expect(siteState(crawlCtx, w, heap)).toEqual({
      epoch: 1,
      done: [],
      unlocked: [],
      spotted: [],
      cleared: false,
      net: emptyNet(),
    });
    expect(levelsOf(crawlCtx, w, testSite)).toBe(testSite.levels);
  });

  it('keys a door the same from either side', () => {
    expect(lockKey(0, { x: 3, y: 0 }, 'w')).toBe(lockKey(0, { x: 2, y: 0 }, 'e'));
    expect(lockKey(1, { x: 2, y: 3 }, 'n')).toBe(lockKey(1, { x: 2, y: 2 }, 's'));
  });

  it('has creatures only where the magical world alone goes', () => {
    const dogs = { ...nth(crawl.sites, 0).wanderers[0], ...cat, id: 'zombie-dog', pack: true };
    const wandered = (id: string) =>
      crawlProblems(cwn, wastes, {
        ...crawl,
        sites: crawl.sites.map((x) =>
          x.id === id ? { ...x, wanderers: [{ ...dogs, weight: 1 } as CrawlLine] } : x,
        ),
      });
    expect(wandered('the-heap')).toEqual([
      'sites/the-heap wanderers: zombie-dog: the plain wastes have no creatures',
    ]);
    expect(wandered('charnel-mall')).toEqual([]);
  });

  it('flags broken content', () => {
    const level = nth(testSite.levels, 0);
    const broken: CrawlContent = {
      ...crawl,
      sentries: [{ ...nth(crawl.sentries, 0), weapon: 'ray' }],
      sites: [
        {
          ...testSite,
          profile: nth(crawl.sites, 0).profile,
          wanderers: [{ ...nth(testSite.wanderers, 0), id: 'nope' }],
          levels: [
            {
              ...level,
              rows: ['+-+-+', '|< <|', '+-+-+'],
              locks: [{ at: { x: 0, y: 0 }, side: 'e', difficulty: 8 }],
              features: [
                { kind: 'trap', at: { x: 9, y: 9 }, trap: 'nope' },
                { kind: 'sentry', at: { x: 0, y: 0 }, sentry: 'nope' },
                {
                  kind: 'foes',
                  at: { x: 0, y: 0 },
                  foes: {
                    ...nth(testSite.wanderers, 0),
                    count: 1,
                    followers: [
                      { ...cat, id: 'zombie-cat' },
                      { ...cat, id: 'zombie-dog', count: 6 },
                      { ...cat, id: 'troll' },
                    ],
                  },
                },
                {
                  kind: 'cache',
                  at: { x: 0, y: 0 },
                  loot: {
                    bullets: null,
                    scrap: null,
                    components: null,
                    fuel: null,
                    items: [{ kind: 'gear', id: 'nope', odds: 1 }],
                    implants: [{ id: 'nope', odds: 1 }],
                  },
                },
              ],
            },
            { ...level, rows: ['+-+', '|x|', '+-+'] },
            { ...level, rows: ['+-+-+', '|<|>|', '+-+-+'], locks: [], features: [] },
          ],
        },
        {
          ...nth(crawl.sites, 0),
          id: 'p',
          profile: {
            ...(nth(crawl.sites, 0).profile as NonNullable<
              CrawlContent['sites'][number]['profile']
            >),
            keep: 3,
            groups: [{ ...nth(testSite.wanderers, 0), kind: 'machine', id: 'nope' }],
            trapKinds: ['nope'],
            sentryKinds: ['nope'],
          },
        },
      ],
    };
    const bad = {
      ...wastes,
      maps: wastes.maps.map((m, i) =>
        i === 0 ? { ...m, sites: [...m.sites, { ...nth(m.sites, 0), crawl: 'gone' }] } : m,
      ),
    };
    const problems = crawlProblems(cwn, bad, broken);
    for (const p of [
      'sentries/ray: unknown weapon ray'.replace('ray:', 'sentry-rifle:'),
      'sites/test-site: give either levels or a profile',
      'sites/test-site wanderers: unknown npc nope',
      'sites/test-site/top: needs one way up (<)',
      'sites/test-site/top: needs one way down (>)',
      'sites/test-site/top: trap at 9,9 is off the level',
      'sites/test-site/top: no locked door at 0,0 e',
      'sites/test-site/top: 0 locked doors but 1 locks listed',
      'sites/test-site/top: unknown trap nope',
      'sites/test-site/top: unknown sentry nope',
      'sites/test-site/top: unknown creature zombie-cat',
      'sites/test-site/top: unaffiliated-street-thug: up to 9 foes, more than 6',
      'sites/test-site/top: unaffiliated-street-thug: more than 3 kinds',
      'sites/test-site/top: unaffiliated-street-thug: people never travel with machines or mindless foes',
      'sites/test-site/top: unknown gear nope',
      'sites/test-site/top: unknown cyber nope',
      'sites/test-site/top: row 1, column 1: unknown cell glyph x',
      'sites/test-site/top: not every square can be reached',
      'sites/p groups: unknown machine nope',
      'sites/p groups: nope: foes inside come as a group or a pack',
      'sites/p: keeps 3 of 3 foes',
      'sites/p: unknown trap nope',
      'sites/p: unknown sentry nope',
      'city-edge: Gate Nine must be a crawl site with a crawl, or neither',
      'city-edge: Gate Nine names unknown crawl site gone',
    ])
      expect(problems).toContain(p);
  });
});
