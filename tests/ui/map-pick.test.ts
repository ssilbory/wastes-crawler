import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseLevelMap } from '../../src/data/dungeon-map.ts';
import { here } from '../../src/game/cwn/crawl/levels.ts';
import { enterSite } from '../../src/game/cwn/crawl/walk.ts';
import type { WalkResult } from '../../src/rules/grid-path.ts';
import type { Cell } from '../../src/rules/grid.ts';
import { CRAWL_CELL, crawlWindow } from '../../src/ui/chrome/CrawlMap.tsx';
import { pickSquare } from '../../src/ui/world/map-pick.ts';
import { advanceWalk } from '../../src/ui/world/useWalk.ts';
import { atSite, crawlCtx } from '../game/cwn/crawl/helpers.ts';

/** An affine matrix as the browser's DOMMatrix keeps it, enough for pickSquare. */
type Matrix = { a: number; d: number; e: number; f: number };

/** A DOMPoint that transforms by a scale-and-shift matrix: node has no DOM. */
class Point {
  constructor(
    public x: number,
    public y: number,
  ) {}
  matrixTransform(m: Matrix) {
    return new Point(m.a * this.x + m.e, m.d * this.y + m.f);
  }
}

/**
 * A click at a client point on an SVG whose view box starts at (x0, y0) in map units and is drawn
 * `scale` pixels a unit from the client point (left, top).
 */
function click(client: [number, number], box: { x0: number; y0: number; scale: number }) {
  const [left, top] = [10, 20];
  const ctm = {
    inverse: (): Matrix => ({
      a: 1 / box.scale,
      d: 1 / box.scale,
      e: box.x0 - left / box.scale,
      f: box.y0 - top / box.scale,
    }),
  };
  const svg = { getScreenCTM: () => ctm };
  return { clientX: client[0], clientY: client[1], currentTarget: svg } as unknown as MouseEvent;
}

describe('picking a square on a level map (src/ui/world/map-pick.ts)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('turns a click into the square under it, however the map is scaled', () => {
    vi.stubGlobal('DOMPoint', Point);
    const picked: Cell[] = [];
    const box = { x0: -2, y0: -2, scale: 2 };
    // Map units (2 + 18 * 1.5, 2 + 18 * 0.5) are square (1, 0) at 18 units a square.
    pickSquare(click([10 + 2 * 29, 20 + 2 * 11], box), 18, 4, 2, (c) => picked.push(c));
    expect(picked).toEqual([{ x: 1, y: 0 }]);
  });

  it('ignores a click off the level, or on a map not on screen', () => {
    vi.stubGlobal('DOMPoint', Point);
    const onPick = vi.fn();
    const box = { x0: -2, y0: -2, scale: 1 };
    pickSquare(click([10, 20], box), 18, 4, 2, onPick);
    pickSquare(click([10 + 2 + 18 * 4 + 1, 30], box), 18, 4, 2, onPick);
    pickSquare(click([30, 20 + 2 + 18 * 2 + 1], box), 18, 4, 2, onPick);
    const offscreen = { ...click([30, 30], box), currentTarget: { getScreenCTM: () => null } };
    pickSquare(offscreen as unknown as MouseEvent, 18, 4, 2, onPick);
    expect(onPick).not.toHaveBeenCalled();
  });

  it('picks the right square on a phone’s window of a big crawl level', () => {
    vi.stubGlobal('DOMPoint', Point);
    const w = atSite();
    enterSite(crawlCtx, w);
    const rows = ['+' + '-+'.repeat(20)];
    for (let y = 0; y < 20; y++) rows.push('|' + '  '.repeat(19) + ' |', '+' + '-+'.repeat(20));
    const parsed = parseLevelMap(rows);
    if (!parsed.ok) throw new Error(parsed.errors.join('; '));
    const h = here(crawlCtx, w);
    const big = {
      ...h,
      map: parsed.map,
      crawl: { ...h.crawl, at: { x: 15, y: 14 }, seen: { 0: ['14,14', '15,14', '16,14'] } },
    };
    const part = crawlWindow(big);
    // Seven squares a side round what's seen, on a level twenty across.
    expect(part).toEqual({
      x: 12 * CRAWL_CELL,
      y: 11 * CRAWL_CELL,
      width: 7 * CRAWL_CELL,
      height: 7 * CRAWL_CELL,
    });
    // The phone draws the window from its corner, less the border, at 1.5 pixels a unit.
    const box = { x0: part.x - 2, y0: part.y - 2, scale: 1.5 };
    const centre = (c: Cell) =>
      [
        10 + ((c.x + 0.5) * CRAWL_CELL - box.x0) * box.scale,
        20 + ((c.y + 0.5) * CRAWL_CELL - box.y0) * box.scale,
      ] as [number, number];
    const picked: Cell[] = [];
    for (const c of [
      { x: 16, y: 14 },
      { x: 12, y: 11 },
    ])
      pickSquare(click(centre(c), box), CRAWL_CELL, 20, 20, (p) => picked.push(p));
    expect(picked).toEqual([
      { x: 16, y: 14 },
      { x: 12, y: 11 },
    ]);
  });
});

describe('a walk a step at a time (src/ui/world/useWalk.ts)', () => {
  it('takes a step, tells onStep, and goes on only while the crew moved', () => {
    const heard: WalkResult[] = [];
    const results: WalkResult[] = [
      { kind: 'moved' },
      { kind: 'arrived' },
      { kind: 'stopped', reason: 'a wall blocks the way' },
    ];
    const asked: Cell[] = [];
    const step = (to: Cell) => {
      asked.push(to);
      return results.shift() as WalkResult;
    };
    const walk = { to: { x: 3, y: 1 }, n: 0 };
    const next = advanceWalk(walk, step, (r) => heard.push(r));
    expect(next).toEqual({ to: { x: 3, y: 1 }, n: 1 });
    expect(advanceWalk(next as typeof walk, step, (r) => heard.push(r))).toBeNull();
    expect(advanceWalk(walk, step, (r) => heard.push(r))).toBeNull();
    expect(asked).toEqual([walk.to, walk.to, walk.to]);
    expect(heard.map((r) => r.kind)).toEqual(['moved', 'arrived', 'stopped']);
  });
});
