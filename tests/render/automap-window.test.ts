import { describe, expect, it } from 'vitest';
import { MAP_CELL, type AutomapCell } from '../../src/render/automap-view.ts';
import { automapWindow, WINDOW_LEAST, WINDOW_MOST } from '../../src/render/automap-window.ts';

/** A level `w` by `h` squares with these squares seen. */
function level(w: number, h: number, seen: [number, number][]) {
  const cells: AutomapCell[] = seen.map(([x, y]) => ({ key: `${x},${y}`, x, y, kind: 'floor' }));
  return { width: w * MAP_CELL, height: h * MAP_CELL, cells };
}

type Cell = { x: number; y: number };

/** A window in squares rather than map units, to read the cases more easily. */
function squares(map: ReturnType<typeof level>, at: Cell, named?: Cell[], located?: Cell[]) {
  const r = automapWindow({ ...map, ...(named && { named }), ...(located && { located }) }, at);
  return [r.x, r.y, r.width, r.height].map((n) => n / MAP_CELL);
}

describe('automap window on a phone (docs/presentation-plan.md, V4)', () => {
  it('frames a few squares seen with the least window, centred on them', () => {
    // Seen 5..7 across and 10..11 down; with a square of margin, 4..8 and 9..12.
    const map = level(20, 20, [
      [5, 10],
      [6, 10],
      [7, 11],
    ]);
    expect(squares(map, { x: 6, y: 10 })).toEqual([3, 8, WINDOW_LEAST, WINDOW_LEAST]);
  });

  it('frames everything seen with a square of margin while it fits', () => {
    const map = level(20, 20, [
      [2, 2],
      [11, 9],
    ]);
    // 1..12 across (12 squares) and 1..10 down (10 squares).
    expect(squares(map, { x: 2, y: 2 })).toEqual([1, 1, WINDOW_MOST, 10]);
  });

  it('follows the party once more has been seen than fits', () => {
    const map = level(30, 30, [
      [0, 0],
      [29, 29],
    ]);
    expect(squares(map, { x: 15, y: 15 })).toEqual([9, 9, WINDOW_MOST, WINDOW_MOST]);
  });

  it('keeps the window on the level at its edges', () => {
    const map = level(30, 30, [
      [0, 0],
      [29, 29],
    ]);
    expect(squares(map, { x: 0, y: 29 })).toEqual([0, 30 - WINDOW_MOST, WINDOW_MOST, WINDOW_MOST]);
    // A small window centred near the edge slides back onto the level.
    expect(squares(level(20, 20, [[0, 19]]), { x: 0, y: 19 })).toEqual([
      0,
      20 - WINDOW_LEAST,
      WINDOW_LEAST,
      WINDOW_LEAST,
    ]);
  });

  it('shows a level smaller than the least window whole', () => {
    expect(squares(level(4, 3, [[1, 1]]), { x: 1, y: 1 })).toEqual([0, 0, 4, 3]);
  });

  it('counts the party square when nothing is seen yet', () => {
    expect(squares(level(20, 20, []), { x: 10, y: 10 })).toEqual([
      7,
      7,
      WINDOW_LEAST,
      WINDOW_LEAST,
    ]);
  });

  it('moves for no stair, trap, or chest marked on the map until Query the Skull marks one', () => {
    const at = { x: 15, y: 15 };
    const glyphs = [
      { x: 18, y: 15, kinds: ['trap'] },
      { x: 15, y: 10, kinds: ['chest'] },
      { x: 13, y: 16, kinds: ['down'] },
    ];
    for (const map of [
      level(30, 30, [[15, 15]]),
      level(30, 30, [
        [0, 0],
        [29, 29],
      ]),
    ]) {
      const marked = { ...map, marks: glyphs, named: [], located: [] };
      expect(automapWindow(marked, at)).toEqual(automapWindow(map, at));
    }
    expect(squares(level(30, 30, [[15, 15]]), at)).toEqual([12, 12, WINDOW_LEAST, WINDOW_LEAST]);
  });

  it('frames a stair named but not yet seen with what has been seen', () => {
    const map = level(20, 20, [
      [5, 10],
      [6, 10],
    ]);
    // The stair at 14,4 widens the frame to 4..15 across and 3..11 down.
    expect(squares(map, { x: 5, y: 10 }, [{ x: 14, y: 4 }])).toEqual([4, 3, WINDOW_MOST, 9]);
  });

  it('frames a located cache the same way', () => {
    const map = level(20, 20, [[5, 10]]);
    expect(squares(map, { x: 5, y: 10 }, [], [{ x: 5, y: 2 }])).toEqual([2, 1, WINDOW_LEAST, 11]);
  });

  it('keeps the party and the nearest marks in view when the marks will not all fit', () => {
    const map = level(30, 30, [[15, 15]]);
    // The stair 2 squares east fits; the one 14 squares west cannot fit with the party.
    const marks = [
      { x: 1, y: 15 },
      { x: 17, y: 15 },
    ];
    expect(squares(map, { x: 15, y: 15 }, marks)).toEqual([13, 12, WINDOW_LEAST, WINDOW_LEAST]);
    // Nearest first: the stair 5 east is kept, so the one 6 west no longer fits.
    const near = [
      { x: 9, y: 15 },
      { x: 20, y: 15 },
    ];
    expect(squares(map, { x: 15, y: 15 }, near)).toEqual([14, 12, 8, WINDOW_LEAST]);
  });

  it('follows the party once more has been seen than fits, sliding to keep a mark in view', () => {
    const map = level(30, 30, [
      [0, 0],
      [29, 29],
    ]);
    // Centred on the party the window spans 9..20; the stair at 22 slides it to 12..23.
    expect(squares(map, { x: 15, y: 15 }, [{ x: 22, y: 15 }])).toEqual([
      12,
      9,
      WINDOW_MOST,
      WINDOW_MOST,
    ]);
    expect(squares(map, { x: 15, y: 15 }, [{ x: 8, y: 20 }])).toEqual([
      7,
      10,
      WINDOW_MOST,
      WINDOW_MOST,
    ]);
  });

  it('picks the north-westerly of two marks equally near when only one fits', () => {
    const map = level(30, 30, [[15, 15]]);
    const marks = [
      { x: 20, y: 15 },
      { x: 10, y: 15 },
    ];
    expect(squares(map, { x: 15, y: 15 }, marks)).toEqual([9, 12, 8, WINDOW_LEAST]);
    expect(squares(map, { x: 15, y: 15 }, [...marks].reverse())).toEqual([9, 12, 8, WINDOW_LEAST]);
  });
});
