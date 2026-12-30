// The map and its key share the same discoveries, including marks beyond explored floor.
import { ahead, cellKey, type Cell } from '../rules/grid.ts';
import { AUTOMAP_KEY, type AutomapMarkKind } from './automap-marks.ts';
import { FACING_NAMES, LOCATED_ART, type Automap } from './automap-view.ts';
import type { LockMark } from './map-key.ts';

type Furniture = Automap['furniture'][number]['kind'];
type Located = Automap['located'][number]['what'];
export type SymbolKind = AutomapMarkKind | Located | Furniture | 'lock' | 'group' | 'sensed';

export interface Discovery {
  kind: SymbolKind;
  title: string;
}

export interface MapPlace extends Cell {
  key: string;
  entries: Discovery[];
  lock?: LockMark;
}

const priority: SymbolKind[] = [
  'trap',
  'boss',
  'out',
  'up',
  'down',
  'vault',
  'hoard',
  'group',
  'chest',
  'sensed',
  'altar',
  'brazier',
  'fountain',
  'bones',
  'rubble',
];

/** Keep the warning on top and list every known detail underneath it. */
export function mapPlaces(map: Automap, distance?: (cell: Cell) => number): MapPlace[] {
  const places = new Map<string, MapPlace>();
  function add(c: Cell, kind: SymbolKind, title: string) {
    const key = cellKey(c);
    const place: MapPlace = places.get(key) ?? { x: c.x, y: c.y, key, entries: [] };
    place.entries.push({ kind, title });
    places.set(key, place);
  }
  for (const mark of map.marks)
    for (const kind of mark.kinds) add(mark, kind, AUTOMAP_KEY[kind].title);
  for (const m of map.located) add(m, m.what, LOCATED_ART[m.what].title);
  for (const g of map.groups) add(g, 'group', g.title);
  for (const m of map.sensed) add(m, 'sensed', 'A working of magic');
  for (const f of map.furniture) add(f, f.kind, f.kind.charAt(0).toUpperCase() + f.kind.slice(1));
  for (const p of places.values())
    p.entries.sort((a, b) => priority.indexOf(a.kind) - priority.indexOf(b.kind));

  // A door belongs to the edge. Inspect it from a seen side without revealing the other cell.
  const seen = new Set(map.cells.map((c) => c.key));
  for (const lock of map.locks) {
    const far = ahead(lock, lock.side);
    // When both approaches are charted, prefer the shorter walk (zero on our own side).
    const near =
      seen.has(cellKey(lock)) &&
      (!distance || !seen.has(cellKey(far)) || distance(lock) <= distance(far));
    const { x, y } = near ? lock : far;
    const side = near ? lock.side : lock.side === 'e' ? 'w' : 'n';
    const key = cellKey(lock) + ',' + lock.side;
    places.set(key, {
      key,
      x,
      y,
      lock,
      entries: [{ kind: 'lock', title: 'Locked door · ' + FACING_NAMES[side] }],
    });
  }
  return [...places.values()].sort((a, b) => a.y - b.y || a.x - b.x);
}
