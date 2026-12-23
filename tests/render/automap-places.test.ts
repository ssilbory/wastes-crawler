import { describe, expect, it } from 'vitest';
import { mapPlaces } from '../../src/render/automap-places.ts';
import { automapWindow, knownWindow } from '../../src/render/automap-window.ts';
import { automap, MAP_CELL, type Automap } from '../../src/render/automap-view.ts';
import { minimapFeatures } from '../../src/render/automap-mini.ts';
import { below, place, state } from '../game/dungeon/helpers.ts';
import { data } from '../game/world/helpers.ts';

function entry() {
  const w = place(below(), 'barrow-upper', 1, 8, 'n');
  const s = state(w);
  s.seen[s.level] = ['1,8', '1,7', '4,2'];
  return w;
}

describe('dungeon discoveries', () => {
  it('frames only known places before and after a reveal, never drawing rock or a route to a mark', () => {
    const w = entry();
    const s = state(w);
    const map = () => automap(w, data) as Automap;
    const before = map();
    const frame = knownWindow(before, s.at);
    expect(frame.width).toBe(7 * MAP_CELL);
    expect(before.cells.map((c) => c.key)).toEqual(['1,8', '1,7']);
    s.sensed[s.level] = ['4,2', '8,1'];
    s.stairs[s.level] = ['9,0'];
    const after = map();
    expect(after.lines).toEqual(before.lines);
    expect(after.cells).toEqual(before.cells);
    expect(after.sensed.map((m) => m.key)).toEqual(['8,1']);
    expect(knownWindow(after, s.at)).toEqual({
      x: 0,
      y: -MAP_CELL,
      width: 11 * MAP_CELL,
      height: 11 * MAP_CELL,
    });
    expect(automapWindow({ ...before, sensed: after.sensed }, s.at).width).toBeGreaterThan(
      automapWindow(before, s.at).width,
    );
    expect(mapPlaces(after).map((p) => p.key)).toEqual(['9,0', '8,1', '1,8']);
    expect(
      mapPlaces({ ...after, located: [{ x: 0, y: 0, key: '0,0', what: 'vault' }] })[0]?.entries[0]
        ?.title,
    ).toBe('A vault');
  });
  it('combines discoveries, keeps a trap first and leaves furniture off the minimap', () => {
    const w = entry();
    const s = state(w);
    s.seen[s.level] = ['4,6', '8,1', '9,0'];
    s.traps[s.level] = { '4,6': 'noticed' };
    s.sensed[s.level] = ['4,6', '8,1', '9,0'];
    s.stairs[s.level] = ['9,0'];
    const map = automap(w, data) as Automap;
    const entries = (m: Automap) => mapPlaces(m).map((p) => p.entries.map((e) => e.kind));
    expect(entries(map)).toEqual([
      ['down', 'sensed'],
      ['sensed', 'altar'],
      ['trap', 'sensed'],
    ]);
    expect(entries(minimapFeatures(map))).toEqual([
      ['down', 'sensed'],
      ['sensed'],
      ['trap', 'sensed'],
    ]);
    expect(map.sensed.map((m) => m.key)).toEqual(['4,6', '8,1', '9,0']);
  });
  it('chooses the reachable side of a known door, preferring the party’s own square', () => {
    const map = automap(entry(), data) as Automap;
    map.locks = [{ x: 1, y: 7, side: 's' }];
    const door = (north: number, south: number) =>
      mapPlaces(map, (c) => (c.y === 7 ? north : south)).find((p) => p.lock);
    expect(door(Infinity, 2)).toMatchObject({ y: 8, entries: [{ title: 'Locked door · north' }] });
    expect(door(2, 0)?.y).toBe(8);
    expect(door(0, 2)?.y).toBe(7);
    map.cells = map.cells.filter((c) => c.y !== 8);
    expect(door(Infinity, 2)?.y).toBe(7);
  });
  it('identifies a locked edge from a known side, even when the far square is blank', () => {
    const map = automap(entry(), data) as Automap;
    map.locks = [
      { x: 1, y: 7, side: 's' },
      { x: 0, y: 7, side: 'e' },
      { x: 1, y: 6, side: 's' },
    ];
    const doors = mapPlaces(map).filter((p) => p.lock);
    expect(doors.map((p) => [p.x, p.y, p.entries[0]?.title])).toEqual([
      [1, 7, 'Locked door · south'],
      [1, 7, 'Locked door · west'],
      [1, 7, 'Locked door · north'],
    ]);
  });
});
