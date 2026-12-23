// Read-only drawing data for the dungeon automap: the cells the party has seen on this level, their
// walls and doors, and an arrow for the party. Secret doors draw as walls until found, and traps
// as floor until known and once disarmed. Groups of people or monsters standing on seen cells are
// marked too, and the stairs, traps, locked doors, and chests (automap-marks.ts), with the stairs
// Query the Skull has named (skull-stairs.ts).
import { knownEdges } from '../game/dungeon/secrets.ts';
import type { GameData } from '../game/character/context.ts';
import type { World } from '../game/world/types.ts';
import { cellKey, FACINGS, type Facing } from '../rules/grid.ts';
import type { CellKind } from '../data/dungeon-map.ts';
import { mapLines, type MapLine } from './map-lines.ts';
import { mapLegend, type MapLegend } from './map-legend.ts';
import type { LockMark, SquareMark } from './map-key.ts';
import {
  automapKey,
  automapLocks,
  automapMarks,
  type AutomapKeyKind,
  type AutomapMarkKind,
} from './automap-marks.ts';
import type { Furniture } from '../data/schemas/index.ts';
import { levelOf } from '../game/dungeon/levels.ts';
import { reachHere } from '../game/dungeon/reach.ts';
import { locatedMarks } from '../game/world/skull-locate.ts';
import { locatedStairs } from '../game/world/skull-stairs.ts';
import { occupantsOf } from './dungeon-occupants.ts';
import { blind } from '../game/dungeon/light.ts';
import { onSpecial } from '../game/dungeon/specials.ts';

/**
 * Whether the map can't be read here (Sam's call, docs/rules-adaptation.md, Dungeon exploration:
 * Darkness): on a square of magical darkness, for a party that can't see in it.
 */
export const automapDark = (w: World, data: GameData): boolean =>
  w.dungeon !== null && onSpecial(w, data, 'darkness') && blind(w, data);

export const MAP_CELL = 16;

export interface AutomapCell {
  key: string;
  x: number;
  y: number;
  /** `out` for the stairs up to the surface. */
  kind: CellKind | 'out';
}

export type AutomapLine = MapLine;

export interface Automap {
  width: number;
  height: number;
  cells: AutomapCell[];
  lines: AutomapLine[];
  /** Magical squares sensed with Apprehending the Arcane Form. */
  sensed: { key: string; x: number; y: number }[];
  /** What Query the Skull has located, still there to find. */
  located: ReturnType<typeof locatedMarks>;
  /** The stairs Query the Skull has named on this level, seen or not. */
  named: ReturnType<typeof locatedStairs>;
  /** Furniture on cells the party has seen (docs/presentation-plan.md, V4). */
  furniture: { key: string; x: number; y: number; kind: Furniture['kind'] }[];
  /**
   * Groups standing on cells the party has seen (Sam's ask): a captive's guards, a garrison, a
   * hoard's guards, a quest's guardians, until they are beaten or gone.
   */
  groups: { key: string; x: number; y: number; title: string }[];
  /** Glyphs on seen squares: the stairs, known armed traps, and unopened chests. */
  marks: SquareMark<AutomapMarkKind>[];
  /** Locked doors on the edges of seen squares, until opened. */
  locks: LockMark[];
  /** The kinds drawn, for the map's key. */
  key: AutomapKeyKind[];
  /** The party's arrow as SVG polygon points. */
  party: string;
}

export const FACING_NAMES: Record<Facing, string> = {
  n: 'north',
  e: 'east',
  s: 'south',
  w: 'west',
};

/** An arrow in the middle of a cell, pointing the way the party faces. */
function arrow(x: number, y: number, f: Facing, size: number): string {
  const [cx, cy, r] = [(x + 0.5) * size, (y + 0.5) * size, size * 0.35];
  const turns = FACINGS.indexOf(f);
  const tip: [number, number][] = [
    [0, -r],
    [r * 0.8, r],
    [-r * 0.8, r],
  ];
  return tip
    .map(([dx, dy]) => {
      // Quarter turns clockwise: (dx, dy) -> (-dy, dx).
      let [px, py] = [dx, dy];
      for (let i = 0; i < turns; i++) [px, py] = [-py, px];
      return `${(cx + px).toFixed(1)},${(cy + py).toFixed(1)}`;
    })
    .join(' ');
}

export function automap(w: World, data: GameData, size = MAP_CELL): Automap | null {
  const s = w.dungeon;
  if (!s) return null;
  const { level, map } = levelOf(data, s.dungeon, s.level);
  // Older saves have solid rock down as seen wherever a whole level was revealed.
  const reach = reachHere(w, data);
  const seen = new Set((s.seen[s.level] ?? []).filter((key) => reach.has(key)));
  const out = new Set(level.links.filter((l) => 'surface' in l.to).map((l) => cellKey(l.at)));
  const cells: AutomapCell[] = [...seen].map((key) => {
    const [x, y] = key.split(',').map(Number) as [number, number];
    const cell = map.cell({ x, y });
    // Traps show while known and armed; secret doors once found (knownEdges).
    const armed = s.traps[s.level]?.[key] === 'noticed';
    const kind = cell === 'trap' && !armed ? 'floor' : out.has(key) ? 'out' : cell;
    return { key, x, y, kind };
  });
  const occupants = occupantsOf(w, data);
  const located = locatedMarks(w, data).filter((m) => reach.has(m.key));
  const named = locatedStairs(w, data).filter((m) => reach.has(m.key));
  const told = new Set(located.map((m) => m.key));
  const marks = automapMarks(cells, occupants, told, named);
  const locks = automapLocks(w, data, cells);
  return {
    width: map.width * size,
    height: map.height * size,
    cells,
    lines: mapLines(cells, knownEdges(w, data), size),
    sensed: (s.sensed[s.level] ?? [])
      .filter((key) => reach.has(key))
      .map((key) => {
        const [x, y] = key.split(',').map(Number) as [number, number];
        return { key, x, y };
      }),
    located,
    named,
    marks,
    locks,
    key: automapKey(marks, locks),
    party: arrow(s.at.x, s.at.y, s.facing, size),
    groups: [...occupants]
      .filter(([key, o]) => o.figures.length > 0 && seen.has(key))
      .map(([key, o]) => {
        const [x, y] = key.split(',').map(Number) as [number, number];
        return { key, x, y, title: o.title };
      }),
    furniture: (level.furniture ?? [])
      .filter((f) => seen.has(`${f.at.x},${f.at.y}`))
      .map((f) => ({ key: `${f.at.x},${f.at.y}`, x: f.at.x, y: f.at.y, kind: f.kind })),
  };
}

/**
 * The marks for what Query the Skull located, drawn even-odd in a 12-unit box: a skull for the
 * boss, an arched door with a keyhole for a vault, a chest for a hoard.
 */
export const LOCATED_ART: Record<Automap['located'][number]['what'], { d: string; title: string }> =
  {
    boss: {
      d: 'M6 1a5 5 0 0 1 5 5v2H9v3H3V8H1V6a5 5 0 0 1 5-5ZM3.5 5.5h2v2h-2ZM6.5 5.5h2v2h-2Z',
      title: "The level's boss",
    },
    vault: { d: 'M2 11V5a4 4 0 0 1 8 0v6ZM5 5h2v4H5Z', title: 'A vault' },
    hoard: {
      d: 'M1 5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1H1ZM1 7h10v4H1ZM5 6h2v2H5Z',
      title: 'A hoard',
    },
  };

/** The mark for a group on the map, drawn in a 12-unit box: two heads over their shoulders. */
export const GROUP_ART =
  'M4 1.5a2 2 0 1 1 0 4a2 2 0 0 1 0-4ZM8.5 2.5a1.7 1.7 0 1 1 0 3.4a1.7 1.7 0 0 1 0-3.4ZM0.5 11V9.5a3.5 3 0 0 1 7 0V11ZM8.3 11V9.3a4.3 3.6 0 0 0-0.9-2.2a3 2.8 0 0 1 4.1 2.4V11Z';

/** A dungeon cell is 10 feet across (docs/rules-adaptation.md, Dungeon exploration: Turns). */
export const CELL_FEET = 10;

/** The automap's legend, labelled in feet. */
export type AutomapLegend = MapLegend;

export const automapLegend = (
  map: Pick<Automap, 'width' | 'height'>,
  size = MAP_CELL,
): AutomapLegend => mapLegend(map, size, { per: CELL_FEET, name: 'feet' });
