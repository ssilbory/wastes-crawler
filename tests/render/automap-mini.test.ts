import { describe, expect, it } from 'vitest';
import { minimapFeatures, minimapWindow } from '../../src/render/automap-mini.ts';
import { MAP_CELL, type Automap } from '../../src/render/automap-view.ts';
import { automapWindow } from '../../src/render/automap-window.ts';

const cell = (x: number, y: number, kind: Automap['cells'][number]['kind']) => ({
  key: `${x},${y}`,
  x,
  y,
  kind,
});

/** An automap with one of everything the full map draws. */
const full: Automap = {
  width: 64,
  height: 64,
  cells: [
    cell(0, 0, 'floor'),
    cell(1, 0, 'out'),
    cell(2, 0, 'up'),
    cell(3, 0, 'down'),
    cell(0, 1, 'trap'),
    cell(1, 1, 'npc'),
  ],
  lines: [],
  sensed: [{ key: '2,1', x: 2, y: 1 }],
  located: [
    { key: '3,3', x: 3, y: 3, what: 'boss' },
    { key: '2,3', x: 2, y: 3, what: 'vault' },
    { key: '1,3', x: 1, y: 3, what: 'hoard' },
  ],
  named: [],
  furniture: [{ key: '0,0', x: 0, y: 0, kind: 'altar' }],
  groups: [{ key: '1,1', x: 1, y: 1, title: 'A garrison' }],
  marks: [
    { x: 1, y: 0, kinds: ['out'] },
    { x: 0, y: 1, kinds: ['trap'] },
    { x: 3, y: 1, kinds: ['chest'] },
  ],
  locks: [{ x: 0, y: 0, side: 'e' }],
  key: ['out', 'trap', 'lock', 'chest'],
  party: '0,0 1,1 2,2',
};

describe('minimap features', () => {
  it('keeps the stairs, way out, and known traps, not the floor or a held captive', () => {
    expect(minimapFeatures(full).cells.map((c) => c.kind)).toEqual(['out', 'up', 'down', 'trap']);
  });

  it('keeps every mark and lock the full map draws', () => {
    const shown = minimapFeatures(full);
    expect(shown.marks).toEqual(full.marks);
    expect(shown.locks).toEqual(full.locks);
  });

  it('keeps located vaults and hoards but not the boss', () => {
    expect(minimapFeatures(full).located.map((m) => m.what)).toEqual(['vault', 'hoard']);
  });

  it('leaves out groups, furniture, and sensed magic', () => {
    expect(Object.keys(minimapFeatures(full)).sort()).toEqual([
      'cells',
      'located',
      'locks',
      'marks',
    ]);
  });

  it('shows nothing on a level with nothing found', () => {
    const empty: Automap = { ...full, cells: [], located: [], marks: [], locks: [] };
    expect(minimapFeatures(empty)).toEqual({ cells: [], located: [], marks: [], locks: [] });
  });
});

describe('minimap window', () => {
  /** A 30-square level seen only where the party stands, with a boss located 7 squares west. */
  const big: Automap = {
    ...full,
    width: 30 * MAP_CELL,
    height: 30 * MAP_CELL,
    cells: [cell(15, 15, 'floor')],
    located: [{ key: '8,15', x: 8, y: 15, what: 'boss' }],
  };
  const at = { x: 15, y: 15 };
  const squares = (r: { x: number; y: number; width: number; height: number }) =>
    [r.x, r.y, r.width, r.height].map((n) => n / MAP_CELL);

  it('leaves out a located boss it does not draw, which the full map frames', () => {
    expect(squares(automapWindow(big, at))).toEqual([7, 12, 10, 7]);
    expect(squares(minimapWindow(big, at))).toEqual([12, 12, 7, 7]);
  });

  it('frames the vaults and hoards it draws, as the full map does', () => {
    const vault: Automap = { ...big, located: [{ key: '8,15', x: 8, y: 15, what: 'vault' }] };
    expect(squares(minimapWindow(vault, at))).toEqual([7, 12, 10, 7]);
  });
});
