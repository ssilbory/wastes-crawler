import { describe, expect, it } from 'vitest';
import {
  dragScroll,
  fitZoom,
  FINE_ZOOMS,
  knownBounds,
  mapDisplay,
  turnsWestUp,
  PAN_SLOP,
  refocus,
  revealScroll,
  stepZoom,
  stillAt,
  viewCentre,
  ZOOMS,
} from '../../src/render/map-zoom.ts';

describe('map zoom', () => {
  it('knows a map that stayed put from one that was moved, through a change of size', () => {
    const box = {
      left: 300,
      top: 80,
      width: 400,
      height: 300,
      scrollWidth: 1200,
      scrollHeight: 900,
    };
    expect(stillAt({ left: 300, top: 80 }, box)).toBe(true);
    expect(stillAt({ left: 340, top: 80 }, box)).toBe(false);
    expect(stillAt({ left: 300, top: 20 }, box)).toBe(false);
    // Its edges came in, and took the scroll with them.
    const shrunk = { ...box, left: 200, top: 50, scrollWidth: 600, scrollHeight: 350 };
    expect(stillAt({ left: 300, top: 80 }, shrunk)).toBe(true);
    expect(stillAt({ left: 300, top: 80 }, { ...shrunk, left: 120 })).toBe(false);
    expect(stillAt({ left: 300, top: 80 }, { ...shrunk, top: 10 })).toBe(false);
  });

  it('steps through the levels, held at the ends', () => {
    expect(stepZoom(1, 1)).toBe(1.2);
    expect(stepZoom(1.2, 1)).toBe(1.5);
    expect(stepZoom(1.5, -1)).toBe(1.2);
    expect(stepZoom(1.5, 1)).toBe(2);
    expect(stepZoom(4, 1)).toBe(4);
    expect(stepZoom(2, -1)).toBe(1.5);
    expect(stepZoom(1, -1)).toBe(1);
    // Between levels, a step goes to the next one either way.
    expect(stepZoom(1.75, 1)).toBe(2);
    expect(stepZoom(1.75, -1)).toBe(1.5);
    expect(stepZoom(9, -1)).toBe(3);
    expect(ZOOMS[0]).toBe(1);
  });

  it('keeps every standard level in the finer steps, with midpoints from 1.5 up', () => {
    expect(stepZoom(1, 1, FINE_ZOOMS)).toBe(1.2);
    expect(stepZoom(1.2, 1, FINE_ZOOMS)).toBe(1.5);
    const upper = ZOOMS.filter((z) => z >= 1.5);
    for (const [i, zoom] of upper.entries()) {
      const next = upper[i + 1];
      if (next === undefined) break;
      const middle = (zoom + next) / 2;
      expect(stepZoom(zoom, 1, FINE_ZOOMS)).toBe(middle);
      expect(stepZoom(middle, 1, FINE_ZOOMS)).toBe(next);
      expect(stepZoom(next, -1, FINE_ZOOMS)).toBe(middle);
    }
    expect(stepZoom(4, 1, FINE_ZOOMS)).toBe(4);
    expect(stepZoom(1, -1, FINE_ZOOMS)).toBe(1);
    expect(
      fitZoom(
        { x0: 0.4, y0: 0, x1: 0.5, y1: 1 },
        { width: 400, height: 350 },
        { width: 800, height: 400 },
        FINE_ZOOMS,
      ),
    ).toBe(1.75);
  });

  it('widens the east-west axis before orienting the chart', () => {
    const size = { width: 400, height: 200 };
    expect(mapDisplay(size)).toMatchObject({ ...size, transform: undefined });
    expect(mapDisplay(size, false, true)).toMatchObject({
      width: 200,
      height: 400,
      transform: 'translate(200 0) rotate(90)',
    });
    expect(mapDisplay(size, true)).toMatchObject({
      width: 480,
      height: 170,
      horizontalScale: 1.2,
      transform: 'scale(1.2 0.85)',
    });
    expect(mapDisplay(size, true, true)).toMatchObject({
      width: 170,
      height: 480,
      horizontalScale: 0.85,
      transform: 'translate(170 0) rotate(90) scale(1.2 0.85)',
    });
  });

  it('turns only a chart taller than wide west-up, on a landscape phone', () => {
    const tall = { width: 300, height: 400 };
    expect(turnsWestUp(tall, false, true)).toBe(true);
    expect(turnsWestUp(tall, false, false)).toBe(false);
    expect(turnsWestUp({ width: 400, height: 300 }, false, true)).toBe(false);
    // Widening stretches east-west, so a nearly square tall chart stays north-up.
    expect(turnsWestUp({ width: 380, height: 400 }, true, true)).toBe(false);
  });

  it('keeps a point under the pointer where it was', () => {
    const before = {
      left: 0,
      top: 0,
      width: 400,
      height: 300,
      scrollWidth: 400,
      scrollHeight: 300,
    };
    const after = { width: 400, height: 300, scrollWidth: 800, scrollHeight: 600 };
    // The point a quarter of the way in stays a quarter of the way across the frame.
    expect(refocus(before, after, { x: 0.25, y: 0.5 })).toEqual({ left: 100, top: 150 });
  });

  it('centres on a point, never scrolling past the edges', () => {
    const before = {
      left: 0,
      top: 0,
      width: 400,
      height: 300,
      scrollWidth: 400,
      scrollHeight: 300,
    };
    const after = { width: 400, height: 300, scrollWidth: 1200, scrollHeight: 900 };
    expect(refocus(before, after, { x: 0.5, y: 0.5 }, true)).toEqual({ left: 400, top: 300 });
    expect(refocus(before, after, { x: 0, y: 1 }, true)).toEqual({ left: 0, top: 600 });
    // Back to the whole map, nothing scrolls.
    const fit = { width: 400, height: 300, scrollWidth: 400, scrollHeight: 300 };
    expect(refocus({ ...before, left: 500, scrollWidth: 1200 }, fit, { x: 0.7, y: 0.2 })).toEqual({
      left: 0,
      top: 0,
    });
  });

  it('finds the middle of what shows', () => {
    expect(
      viewCentre({
        left: 400,
        top: 0,
        width: 400,
        height: 300,
        scrollWidth: 1200,
        scrollHeight: 300,
      }),
    ).toEqual({ x: 0.5, y: 0.5 });
  });

  it('boxes the known hexes with a margin, clamped to the map', () => {
    const cell = (cx: number, cy: number, terrain: string | null) => ({ cx, cy, terrain });
    const map = { width: 200, height: 100 };
    const cells = [cell(50, 40, 'plains'), cell(70, 60, 'hills'), cell(150, 90, null)];
    expect(knownBounds(cells, map, 10)).toEqual({ x0: 0.2, y0: 0.3, x1: 0.4, y1: 0.7 });
    // The margin never reaches past the map.
    expect(knownBounds([cell(5, 95, 'plains'), cell(150, 90, null)], map, 10)).toEqual({
      x0: 0,
      y0: 0.85,
      x1: 0.075,
      y1: 1,
    });
    // Nothing known, or everything: Fit already shows what matters.
    expect(knownBounds([cell(5, 5, null)], map, 10)).toBeNull();
    expect(knownBounds([cell(5, 5, 'plains')], map, 10)).toBeNull();
  });

  it('zooms as close as the box allows, and no closer than the levels', () => {
    // A map as wide as its frame and half as tall: zoomed z times, it is z frames wide.
    const frame = { width: 400, height: 300 };
    const map = { width: 800, height: 400 };
    // A small box takes the closest level.
    expect(fitZoom({ x0: 0.4, y0: 0.4, x1: 0.5, y1: 0.5 }, frame, map)).toBe(4);
    // A third of the width allows 3, not 4.
    expect(fitZoom({ x0: 0, y0: 0.4, x1: 0.33, y1: 0.5 }, frame, map)).toBe(3);
    // The whole height: zoomed 1.5 times the map is 300 tall, just the frame; 2 is too tall.
    expect(fitZoom({ x0: 0.4, y0: 0, x1: 0.5, y1: 1 }, frame, map)).toBe(1.5);
    // Too big for any zoom: Fit.
    expect(fitZoom({ x0: 0.1, y0: 0.4, x1: 0.9, y1: 0.5 }, frame, map)).toBe(1.2);
    expect(fitZoom({ x0: 0, y0: 0, x1: 1, y1: 1 }, { width: 400, height: 100 }, map)).toBe(1);
  });

  it('scrolls to a mark only when part of it is out of view', () => {
    const box = {
      left: 100,
      top: 50,
      width: 200,
      height: 100,
      scrollWidth: 1000,
      scrollHeight: 500,
    };
    const mark = (x: number, y: number) => ({
      x0: x - 0.01,
      x1: x + 0.01,
      y0: y - 0.02,
      y1: y + 0.02,
    });
    const reveal = (x: number, y: number) => revealScroll(box, mark(x, y), { x, y });
    expect(reveal(0.2, 0.2)).toBeNull();
    // Touching the frame's edges still shows it all.
    expect(reveal(0.11, 0.12)).toBeNull();
    expect(reveal(0.29, 0.28)).toBeNull();
    // Cut off or gone on any side, it moves to the middle.
    expect(reveal(0.295, 0.2)).toEqual({ left: 195, top: 50 });
    expect(reveal(0.105, 0.2)).toEqual({ left: 5, top: 50 });
    expect(reveal(0.2, 0.3)).toEqual({ left: 100, top: 100 });
    expect(reveal(0.2, 0.115)).toEqual({ left: 100, top: 8 });
    // As far as the map's edges allow.
    expect(reveal(0.98, 0.96)).toEqual({ left: 800, top: 400 });
    expect(reveal(0.02, 0.04)).toEqual({ left: 0, top: 0 });

    // Under the buttons in the frame's corner it counts as hidden; beside them it doesn't.
    const under = (x: number, y: number) =>
      revealScroll(box, mark(x, y), { x, y }, [{ x0: 10, y0: 10, x1: 60, y1: 30 }]);
    expect(under(0.13, 0.14)).toEqual({ left: 30, top: 20 });
    expect(under(0.165, 0.14)).toEqual({ left: 65, top: 20 });
    expect(under(0.18, 0.14)).toBeNull();
    expect(under(0.13, 0.19)).toBeNull();
    expect(under(0.105, 0.16)).toEqual({ left: 5, top: 30 });
    // In the map's own corner there is nowhere left to scroll.
    const corner = { ...box, left: 0, top: 0 };
    expect(
      revealScroll(corner, mark(0.03, 0.04), { x: 0.03, y: 0.04 }, [
        { x0: 10, y0: 10, x1: 60, y1: 30 },
      ]),
    ).toBeNull();
  });

  it('drags the map against the pointer, past a little slop', () => {
    const start = { x: 100, y: 100, left: 300, top: 200 };
    // A shaky click is not a drag.
    expect(dragScroll(start, { x: 102, y: 103 }, false)).toBeNull();
    expect(dragScroll(start, { x: 100, y: 100 }, false)).toBeNull();
    // Past the slop, the scroll moves against the pointer.
    expect(dragScroll(start, { x: 100 + PAN_SLOP, y: 100 }, false)).toEqual({
      left: 300 - PAN_SLOP,
      top: 200,
    });
    expect(dragScroll(start, { x: 60, y: 150 }, false)).toEqual({ left: 340, top: 150 });
    // Once panning, even a small move follows.
    expect(dragScroll(start, { x: 101, y: 99 }, true)).toEqual({ left: 299, top: 201 });
  });
});
