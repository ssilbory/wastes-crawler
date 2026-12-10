import { describe, expect, it } from 'vitest';
import type { EdgeKind } from '../../src/data/dungeon-map.ts';
import {
  drawnKinds,
  gatherMarks,
  keyText,
  lockMarks,
  SHARED_KEY,
} from '../../src/render/map-key.ts';
import { LEGEND_HEIGHT, mapLegend } from '../../src/render/map-legend.ts';
import { floorPath, mapLines, wallPath } from '../../src/render/map-lines.ts';
import type { Cell, Facing } from '../../src/rules/grid.ts';

describe('map lines', () => {
  // Two squares side by side: a door between them, a secret door north of the first.
  const edge = (c: Cell, side: Facing): EdgeKind =>
    (c.x === 0 && side === 'e') || (c.x === 1 && side === 'w')
      ? 'door'
      : c.x === 0 && side === 'n'
        ? 'secret'
        : side === 's'
          ? 'open'
          : 'wall';
  const squares = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
  ];

  it('draws each closed edge once, a secret door as a wall', () => {
    const lines = mapLines(squares, edge, 10);
    expect(lines.map((l) => [l.key, l.kind])).toEqual([
      ['0,0,10,0', 'wall'],
      ['10,0,10,10', 'door'],
      ['0,0,0,10', 'wall'],
      ['10,0,20,0', 'wall'],
      ['20,0,20,10', 'wall'],
    ]);
    expect(wallPath(lines)).toBe('M0 0L10 0M0 0L0 10M10 0L20 0M20 0L20 10');
  });

  it('fills the squares as one path', () => {
    expect(floorPath(squares, 10)).toBe('M0 0h10v10h-10ZM10 0h10v10h-10Z');
    expect(floorPath([], 10)).toBe('');
  });
});

describe('map legend', () => {
  it('scales the bar to the map, up to five squares, in the unit given', () => {
    const legend = mapLegend({ width: 200, height: 100 }, 20, { per: 3, name: 'meters' });
    expect(legend.label).toBe('15 meters');
    expect(legend.blocks.map((b) => [b.x, b.dark])).toEqual([
      [0, true],
      [20, false],
      [40, true],
      [60, false],
      [80, true],
    ]);
    expect(legend.y).toBe(112);
    expect(legend.compass).toEqual({ x: 192, y: 100 + LEGEND_HEIGHT / 2 + 1 });
    expect(mapLegend({ width: 40, height: 40 }, 20, { per: 3, name: 'meters' }).label).toBe(
      '3 meters',
    );
  });
});

describe('map key', () => {
  it('gathers marks by square, each square’s kinds in key order', () => {
    const order = ['a', 'b', 'c'] as const;
    expect(
      gatherMarks(
        [
          { x: 1, y: 1, kind: 'c' },
          { x: 0, y: 0, kind: 'b' },
          { x: 1, y: 1, kind: 'a' },
        ],
        order,
      ),
    ).toEqual([
      { x: 1, y: 1, kinds: ['a', 'c'] },
      { x: 0, y: 0, kinds: ['b'] },
    ]);
  });

  it('names each locked door once by its west or north square', () => {
    const locked = (c: Cell, side: Facing) =>
      (c.x === 1 && c.y === 1 && (side === 'w' || side === 'n')) ||
      (c.x === 0 && c.y === 1 && side === 'e');
    expect(
      lockMarks(
        [
          { x: 0, y: 1 },
          { x: 1, y: 1 },
        ],
        locked,
      ),
    ).toEqual([
      { x: 0, y: 1, side: 'e' },
      { x: 1, y: 0, side: 's' },
    ]);
  });

  it('keys the kinds drawn in order, as a line of text', () => {
    expect(drawnKinds(['up', 'down', 'trap'], ['trap', 'up', 'trap'])).toEqual(['up', 'trap']);
    expect(keyText(['up', 'trap'], SHARED_KEY)).toBe('↑ stairs up · ✕ trap');
  });
});
