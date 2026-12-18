import { describe, expect, it } from 'vitest';
import { here, lockKey, mapOf } from '../../src/game/cwn/crawl/levels.ts';
import { enterSite } from '../../src/game/cwn/crawl/walk.ts';
import {
  crawlLegend,
  lockMarks,
  mapKeyKinds,
  minimapMarks,
  seenSquares,
  seenStairs,
  squareMarks,
} from '../../src/render/crawl-marks.ts';
import { cellKey } from '../../src/rules/grid.ts';
import { atSite, crawlCtx } from '../game/cwn/crawl/helpers.ts';
import { featuresOf, raiding } from '../game/cwn/crawl/raid-helpers.ts';
import { ctx } from '../game/cwn/wastes/helpers.ts';

const EVERY = ['0,0', '1,0', '2,0', '3,0', '0,1', '1,1', '2,1', '3,1'];

/** The crew inside the test site, on a level, having seen some of its squares. */
function seeing(seen: string[], level = 0) {
  const w = atSite();
  enterSite(crawlCtx, w);
  const crawl = w.crawl as NonNullable<typeof w.crawl>;
  crawl.level = level;
  crawl.seen = { [level]: seen };
  return { crawl, h: () => here(crawlCtx, w) };
}

const kinds = (h: ReturnType<typeof here>) => squareMarks(h).map((m) => [m.x, m.y, m.kinds]);

/** The crew on a level of the test site with a column of solid rock on its right, all of it seen. */
function rocky(at = { x: 0, y: 0 }) {
  const { crawl, h } = seeing([...EVERY, '4,0', '4,1']);
  crawl.at = at;
  const rows = ['+-+-+-+-+-+', '|<    l | |', '+ + + + +-+', '|     |>| |', '+-+-+-+-+-+'];
  return { ...h(), map: mapOf({ ...h().level, rows }) };
}

describe('seen squares on the crawl map', () => {
  it('leaves out solid rock a save has down as seen, but not under the crew', () => {
    expect(seenSquares(rocky()).map(cellKey)).toEqual(EVERY);
    expect(seenSquares(rocky({ x: 4, y: 1 })).map(cellKey)).toEqual([...EVERY, '4,1']);
  });

  it('marks nothing in the rock', () => {
    const h = rocky();
    h.crawl.link = { level: 0, at: { x: 4, y: 0 } };
    expect(squareMarks(h).flatMap((m) => m.kinds)).not.toContain('link');
  });
});

describe('crawl map marks', () => {
  it('marks only seen squares, and no marks at all when nothing is seen', () => {
    const { h } = seeing([]);
    expect(squareMarks(h())).toEqual([]);
    expect(lockMarks(h())).toEqual([]);
    expect(mapKeyKinds(h())).toEqual([]);
    const { crawl, h: unvisited } = seeing([]);
    crawl.seen = {};
    expect(mapKeyKinds(unvisited())).toEqual([]);
    expect(kinds(seeing(['1,0', '2,0']).h())).toEqual([
      [1, 0, ['cache']],
      [2, 0, ['terminal']],
    ]);
  });

  it('marks terminals, cameras, caches, and safes, but never placed foes', () => {
    expect(kinds(seeing(EVERY).h())).toEqual([
      [1, 0, ['cache']],
      [0, 1, ['safe']],
      [2, 1, ['camera']],
      [2, 0, ['terminal']],
    ]);
  });

  it('hides a looted cache and an opened safe', () => {
    const { h } = seeing(EVERY);
    h().state.done.push('0:1,0:cache', '0:0,1:safe');
    expect(kinds(h())).toEqual([
      [2, 1, ['camera']],
      [2, 0, ['terminal']],
    ]);
  });

  it('marks a trap only once spotted, and not once disarmed', () => {
    const { h } = seeing(['1,1']);
    expect(squareMarks(h())).toEqual([]);
    h().state.spotted.push('0:1,1:trap');
    expect(kinds(h())).toEqual([[1, 1, ['trap']]]);
    h().state.done.push('0:1,1:trap');
    expect(squareMarks(h())).toEqual([]);
  });

  it('marks a sentry gun until it is done', () => {
    const { h } = seeing(['1,0'], 1);
    expect(kinds(h())).toEqual([[1, 0, ['sentry']]]);
    h().state.done.push('1:1,0:sentry');
    expect(squareMarks(h())).toEqual([]);
  });

  it('marks the dropped link and a hacker left behind on their level only', () => {
    const { crawl, h } = seeing(['2,0', '3,1']);
    crawl.link = { level: 0, at: { x: 2, y: 0 } };
    crawl.hacker = { id: 'a', level: 0, at: { x: 2, y: 0 } };
    expect(kinds(h())).toEqual([[2, 0, ['hacker', 'link', 'terminal']]]);
    expect(mapKeyKinds(h())).toEqual(['down', 'hacker', 'lock']);
    crawl.link = { level: 1, at: { x: 3, y: 1 } };
    crawl.hacker = { id: 'a', level: 1, at: { x: 3, y: 1 } };
    expect(kinds(h())).toEqual([[2, 0, ['terminal']]]);
    crawl.link = { level: 0, at: { x: 0, y: 1 } };
    expect(kinds(h())).toEqual([[2, 0, ['terminal']]]);
  });

  it('marks a locked door once, from either side, until it is unlocked', () => {
    const { h } = seeing(['2,0', '3,0']);
    expect(lockMarks(h())).toEqual([{ x: 2, y: 0, side: 'e' }]);
    h().state.unlocked.push(lockKey(0, { x: 3, y: 0 }, 'w'));
    expect(lockMarks(h())).toEqual([]);
  });

  it('names a door on a north side by the square above it', () => {
    const { h } = seeing(['0,1']);
    const map = { ...h().map, locked: (_: unknown, side: string) => side === 'n' };
    expect(lockMarks({ ...h(), map })).toEqual([{ x: 0, y: 0, side: 's' }]);
  });

  it('keys the stairs and marks drawn, in order', () => {
    const { h } = seeing(EVERY);
    expect(seenStairs(h()).map((s) => s.kind)).toEqual(['out', 'down']);
    expect(mapKeyKinds(h())).toEqual([
      'out',
      'down',
      'terminal',
      'camera',
      'safe',
      'cache',
      'lock',
    ]);
  });

  it('labels the scale in meters, three a square', () => {
    const { h } = seeing([]);
    expect(crawlLegend(h(), 18).label).toBe('3 meters');
  });
});

describe('crawl minimap marks', () => {
  it('keeps the crew’s marks and the finds, and drops sentries and cameras', () => {
    expect(
      minimapMarks([
        { x: 0, y: 0, kinds: ['hacker', 'link'] },
        { x: 1, y: 0, kinds: ['terminal', 'safe', 'cache', 'trap'] },
        { x: 2, y: 0, kinds: ['sentry', 'camera'] },
        { x: 3, y: 0, kinds: ['camera', 'cache'] },
      ]),
    ).toEqual([
      { x: 0, y: 0, kinds: ['hacker', 'link'] },
      { x: 1, y: 0, kinds: ['terminal', 'safe', 'cache', 'trap'] },
      { x: 3, y: 0, kinds: ['cache'] },
    ]);
    expect(minimapMarks([])).toEqual([]);
  });
});

describe('a raider camp’s vehicle on the crawl map', () => {
  it('shows while it stands parked, and not once it ran or was taken', () => {
    const w = raiding();
    const crawl = w.crawl as NonNullable<typeof w.crawl>;
    const at = (featuresOf(w, 'vehicle')[0] as { at: { x: number; y: number } }).at;
    crawl.seen = { 0: [cellKey(at)] };
    const marks = () => squareMarks(here(ctx, w)).flatMap((m) => m.kinds);
    expect(marks()).toEqual(['vehicle']);
    expect(minimapMarks(squareMarks(here(ctx, w))).flatMap((m) => m.kinds)).toContain('vehicle');
    (crawl.raid as { runnerAt: number | null }).runnerAt = null;
    expect(marks()).toEqual([]);
  });
});
