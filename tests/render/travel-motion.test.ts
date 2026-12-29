import { describe, expect, it } from 'vitest';
import { MarkerFigureSchema } from '../../src/data/schemas/index.ts';
import { hexCells, placeIcons, type HexCell } from '../../src/render/hex-view.ts';
import {
  MARKER_REACH,
  markerSpot,
  TRAIL_FADE,
  trailDots,
  travelerAt,
  travelTime,
  voyage,
} from '../../src/render/travel-motion.ts';
import { BEYOND } from '../../src/render/pixel/frame.ts';
import { UNIT } from '../../src/render/pixel/hexgrid.ts';
import { travelerFrame } from '../../src/render/pixel/overland-marks.ts';
import { regionMap } from '../../src/game/world/region.ts';
import { data, world } from '../game/world/helpers.ts';

const SIZE = 18;
const w = world();
const cells = hexCells(regionMap(data, w.region), w, [], SIZE);
const at = (col: number, row: number) =>
  cells.find((c) => c.col === col && c.row === row) as HexCell;
const path = (...keys: [number, number][]) => keys.map(([col, row]) => ({ col, row }));

describe('the playback’s time', () => {
  it('grows with the way, never past 1500 ms with the fade', () => {
    const FRAME = 1000 / 60;
    expect(travelTime(1)).toBeLessThan(travelTime(3));
    for (const steps of [1, 2, 5, 28, 500]) {
      expect(travelTime(steps)).toBeLessThanOrEqual(1000);
      expect(travelTime(steps) + TRAIL_FADE + 2 * FRAME).toBeLessThan(1500);
    }
  });
});

describe('the traveler', () => {
  it('reaches as far as the widest marker drawn, smooth or pixel', () => {
    const smooth = 19 / 2;
    expect(MARKER_REACH).toBeGreaterThanOrEqual(smooth);
    for (const art of ['party', 'coach', ...MarkerFigureSchema.options] as const) {
      const { frame } = travelerFrame(art, 0, 0);
      const row = (y: number) =>
        frame.depth.slice(y * frame.width, (y + 1) * frame.width).filter((d) => d !== BEYOND);
      const widest = Math.max(...Array.from({ length: frame.height }, (_, y) => row(y).length));
      expect(MARKER_REACH).toBeGreaterThanOrEqual((widest * UNIT) / 2);
    }
  });

  it('stands beside a landmark and in the middle of open land', () => {
    expect(markerSpot(at(5, 7), SIZE, false).x).toBe(at(5, 7).cx);
    const town = at(3, 8);
    const north = markerSpot({ ...town, party: false }, SIZE, false);
    const { dx, dy } = placeIcons({ ...town, party: true }).at(-1) as { dx: number; dy: number };
    expect(north).toEqual({ x: town.cx + dx * SIZE, y: town.cy + dy * SIZE });
    // West-up, the screen's right is the map's north.
    const west = markerSpot(town, SIZE, true);
    expect(west).toEqual({ x: town.cx + dy * SIZE, y: town.cy - dx * SIZE });
  });

  it.each([false, true])('starts and stops as the settled marker stands (west-up %s)', (westUp) => {
    const v = voyage(cells, path([3, 8], [2, 8], [1, 7]), SIZE, westUp);
    expect(v.stops.map((c) => c.key)).toEqual(['3,8', '2,8', '1,7']);
    expect(travelerAt(v, 0)).toMatchObject({ ...markerSpot(at(3, 8), SIZE, westUp), lift: 0 });
    for (const ms of [v.move, v.move + 200])
      expect(travelerAt(v, ms)).toMatchObject({
        ...markerSpot(at(1, 7), SIZE, westUp),
        left: false,
        lift: 0,
      });
    const mid = travelerAt(v, v.move / 2);
    expect(mid.at).toBeCloseTo(v.length / 2);
    if (!westUp) expect(mid.left).toBe(true);
  });

  it('bobs as it goes, with fewer bobs than hexes on a long trip', () => {
    const lifts = (v: ReturnType<typeof voyage>) =>
      Array.from({ length: 200 }, (_, i) => travelerAt(v, (v.move * i) / 200).lift);
    const peaks = (l: number[]) =>
      l.filter((y, i) => y > 0.5 && y >= (l[i - 1] ?? 0) && y > (l[i + 1] ?? 0)).length;
    const short = lifts(voyage(cells, path([3, 8], [4, 8]), SIZE, false));
    expect(Math.max(...short)).toBeLessThanOrEqual(1);
    expect(peaks(short)).toBe(2);
    const road = Array.from({ length: 16 }, (_, i): [number, number] => [3 + i, 8]);
    expect(peaks(lifts(voyage(cells, path(...road), SIZE, false)))).toBe(8);
  });
});

describe('the trail', () => {
  it('is dotted evenly along the way', () => {
    const v = voyage(cells, path([3, 8], [4, 8], [5, 8]), SIZE, false);
    const dots = trailDots(v.way, 8);
    expect(dots.length).toBeGreaterThan(5);
    expect(dots[0]?.at).toBe(4);
    expect(dots.every((d, i) => i === 0 || d.at - (dots[i - 1]?.at ?? 0) === 8)).toBe(true);
  });

  it('adds no dots over ground it has already covered', () => {
    const once = trailDots(voyage(cells, path([3, 8], [4, 8]), SIZE, false).way, 8);
    const twice = voyage(cells, path([5, 8], [4, 8], [5, 8], [4, 8], [5, 8]), SIZE, false);
    const dots = trailDots(twice.way, 8);
    for (const [i, a] of dots.entries())
      for (const b of dots.slice(i + 1))
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(6);
    expect(dots.length).toBeLessThan(once.length * 3);
  });
});
