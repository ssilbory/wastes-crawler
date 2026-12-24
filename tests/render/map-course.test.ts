import { describe, expect, it } from 'vitest';
import { course, distanceAt, pointAt, waypoints } from '../../src/render/map-course.ts';

const at = (cx: number, cy: number) => ({ cx, cy });
const spot = (x: number, y: number) => ({ x, y });

describe('a course over the hexes', () => {
  it('runs through shared edges and rounds the hexes between', () => {
    const stops = [at(0, 0), at(10, 0), at(20, 10)];
    expect(course(stops, spot(0, 7), spot(20, 17))).toBe('M0 7L5 0Q10 0 15 5L20 17');
    expect(course([at(3, 4)], spot(3, 4), spot(3, 4))).toBe('M3 4L3 4');
  });

  it('is measured along the same bends', () => {
    const stops = [at(0, 0), at(10, 0), at(20, 10)];
    const way = waypoints(stops, spot(0, 0), spot(20, 10), false);
    expect(way[0]).toMatchObject({ x: 0, y: 0, at: 0 });
    expect(way.at(-1)).toMatchObject({ x: 20, y: 10 });
    expect(way).toContainEqual(expect.objectContaining({ x: 5, y: 0 }));
    expect(way).toContainEqual(expect.objectContaining({ x: 15, y: 5 }));
    const lengths = way.map((p) => p.at);
    expect(lengths).toEqual([...lengths].sort((a, b) => a - b));
    // The curve cuts the corner, so it is shorter than going through the middle hex's center.
    expect(way.at(-1)?.at).toBeLessThan(10 + Math.hypot(10, 10));
    expect(way.at(-1)?.at).toBeGreaterThan(Math.hypot(20, 10));
  });

  it('turns back inside the far hex on a return over the same ground', () => {
    const way = waypoints([at(0, 0), at(30, 0), at(0, 0)], spot(0, 0), spot(0, 0), false);
    const far = Math.max(...way.map((p) => p.x));
    expect(far).toBeGreaterThan(15);
    expect(way.at(-1)).toMatchObject({ x: 0, y: 0, left: true });
    expect(way.find((p) => p.x === far)?.left).toBe(false);
  });

  it('faces the way it moves on screen', () => {
    const lefts = (dx: number, dy: number, westUp: boolean) =>
      waypoints([at(0, 0), at(dx, dy)], spot(0, 0), spot(dx, dy), westUp).at(-1)?.left;
    expect([lefts(30, 0, false), lefts(-30, 0, false), lefts(0, 30, false)]).toEqual([
      false,
      true,
      false,
    ]);
    // West-up, south is the screen's left.
    expect([lefts(0, 30, true), lefts(0, -30, true), lefts(-30, 0, true)]).toEqual([
      true,
      false,
      false,
    ]);
  });

  it('keeps its heading along a winding road, and turns where the way does', () => {
    const road = Array.from({ length: 8 }, (_, i) => at(27 * i, i % 2 ? 15 : 0));
    const wound = waypoints(road, spot(0, 0), spot(189, 15), true);
    expect(new Set(wound.slice(2, -2).map((p) => p.left)).size).toBe(1);
    const there = [at(0, 0), at(30, 0), at(60, 0), at(30, 0), at(0, 0)];
    const loop = waypoints(there, spot(0, 0), spot(0, 0), false);
    const far = loop.findIndex((p) => p.x === Math.max(...loop.map((q) => q.x)));
    expect(loop.slice(0, far + 1).every((p) => !p.left)).toBe(true);
    expect(loop.slice(far + 1).every((p) => p.left)).toBe(true);
    const back = waypoints([at(0, 0), at(-30, 0), at(-30, 30)], spot(0, 0), spot(-30, 60), false);
    expect(back.at(-1)?.left).toBe(true);
  });

  it('finds the point at a distance, held at the end', () => {
    const way = waypoints([at(0, 0), at(10, 0)], spot(0, 0), spot(10, 0), false);
    expect(pointAt(way, 0)).toMatchObject({ x: 0, y: 0 });
    expect(pointAt(way, 7)).toMatchObject({ x: 7, y: 0, at: 7 });
    expect(pointAt(way, 99)).toMatchObject({ x: 10, y: 0 });
  });
});

describe('the pace', () => {
  it('eases in and out, covering the whole way', () => {
    expect(distanceAt(0)).toBe(0);
    expect(distanceAt(1)).toBe(1);
    expect(distanceAt(0.5)).toBeCloseTo(0.5);
    expect(distanceAt(0.1)).toBeLessThan(0.1);
    expect(distanceAt(0.9)).toBeGreaterThan(0.9);
    const steps = Array.from({ length: 101 }, (_, i) => distanceAt(i / 100));
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
  });
});
