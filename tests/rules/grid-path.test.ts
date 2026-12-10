import { describe, expect, it } from 'vitest';
import { facingTo, gridPath, turnTo } from '../../src/rules/grid-path.ts';
import { cellKey, type Cell, type Facing } from '../../src/rules/grid.ts';

/** A 3 by 3 grid: every square open but those listed, every edge crossable but those listed. */
function grid(closed: string[] = [], walls: string[] = []) {
  const enter = (c: Cell) =>
    c.x >= 0 && c.y >= 0 && c.x < 3 && c.y < 3 && !closed.includes(cellKey(c));
  const cross = (c: Cell, side: Facing) => !walls.includes(`${cellKey(c)}${side}`);
  return { enter, cross };
}

describe('gridPath', () => {
  it('finds the shortest way, trying north, east, south, then west first', () => {
    const { enter, cross } = grid();
    expect(gridPath({ x: 0, y: 0 }, { x: 0, y: 0 }, enter, cross)).toEqual([]);
    expect(gridPath({ x: 0, y: 0 }, { x: 1, y: 1 }, enter, cross)).toEqual([
      { x: 1, y: 0 },
      { x: 1, y: 1 },
    ]);
    expect(gridPath({ x: 2, y: 2 }, { x: 1, y: 1 }, enter, cross)).toEqual([
      { x: 2, y: 1 },
      { x: 1, y: 1 },
    ]);
  });

  it('goes round closed squares and uncrossable edges', () => {
    const { enter, cross } = grid(['1,0', '1,1'], ['0,2e']);
    expect(gridPath({ x: 0, y: 0 }, { x: 2, y: 0 }, enter, cross)).toBeNull();
    const open = grid(['1,1'], ['0,0e']);
    expect(gridPath({ x: 0, y: 0 }, { x: 2, y: 0 }, open.enter, open.cross)).toEqual([
      { x: 0, y: 1 },
      { x: 0, y: 2 },
      { x: 1, y: 2 },
      { x: 2, y: 2 },
      { x: 2, y: 1 },
      { x: 2, y: 0 },
    ]);
  });

  it('has no way to a square it may not enter', () => {
    const { enter, cross } = grid(['2,2']);
    expect(gridPath({ x: 0, y: 0 }, { x: 2, y: 2 }, enter, cross)).toBeNull();
  });
});

describe('facing and turning', () => {
  it('faces the square beside', () => {
    const at = { x: 1, y: 1 };
    expect(facingTo(at, { x: 1, y: 0 })).toBe('n');
    expect(facingTo(at, { x: 2, y: 1 })).toBe('e');
    expect(facingTo(at, { x: 1, y: 2 })).toBe('s');
    expect(facingTo(at, { x: 0, y: 1 })).toBe('w');
  });

  it('turns the short way, or not at all', () => {
    expect(turnTo('n', 'n')).toBeNull();
    expect(turnTo('n', 'e')).toBe('right');
    expect(turnTo('n', 's')).toBe('around');
    expect(turnTo('n', 'w')).toBe('left');
    expect(turnTo('w', 'n')).toBe('right');
  });
});
