import { describe, expect, it } from 'vitest';
import { parseLevelMap, type LevelMap } from '../src/data/dungeon-map.ts';
import { cellsOf, levelReach, reachable } from '../src/data/level-reach.ts';

function mapOf(rows: string[]): LevelMap {
  const parsed = parseLevelMap(rows);
  if (!parsed.ok) throw new Error(parsed.errors.join('; '));
  return parsed.map;
}

// Stairs, then an open edge, a door, a locked door, and a secret door; below, rock but for a pocket.
const ROWS = ['+-+-+-+-+-+', '|<  d l s |', '+-+-+-+-+-+', '| |   | | |', '+-+-+-+-+-+'];
const TOP = ['0,0', '1,0', '2,0', '3,0', '4,0'];

describe('the squares of a level that can be reached', () => {
  it('lists a level’s squares row by row', () => {
    expect(cellsOf(mapOf(['+-+-+', '|   |', '+ + +', '|   |', '+-+-+']))).toEqual([
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 0, y: 1 },
      { x: 1, y: 1 },
    ]);
  });

  it('goes through openings and every kind of door, and stops at walls', () => {
    const map = mapOf(ROWS);
    expect([...reachable(map, [{ x: 4, y: 0 }])].sort()).toEqual(TOP);
    expect([...reachable(map, [{ x: 1, y: 1 }])]).toEqual(['1,1', '2,1']);
    expect([...reachable(map, [])]).toEqual([]);
  });

  it('starts from every stair up and down', () => {
    const map = mapOf(['+-+-+-+-+', '|<| |>  |', '+-+-+-+-+']);
    expect([...levelReach(map)].sort()).toEqual(['0,0', '2,0', '3,0']);
  });

  it('works the stairs’ share out once, and adds what other squares lead to without keeping it', () => {
    const map = mapOf(ROWS);
    const base = levelReach(map);
    expect([...base].sort()).toEqual(TOP);
    expect(levelReach(map, [{ x: 2, y: 0 }])).toBe(base);
    expect([...levelReach(map, [{ x: 2, y: 1 }])].sort()).toEqual([...TOP, '1,1', '2,1'].sort());
    expect(levelReach(map)).toBe(base);
  });
});
