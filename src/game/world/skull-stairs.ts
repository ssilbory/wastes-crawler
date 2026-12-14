// Query the Skull's stairs question (vendor/wwn-srd/4.0 Magic and Spellcasting/4.6.0 Necromancer
// Spells.md; Sam's call, 2026-12-13, docs/rules-adaptation.md, Necromancer spells outside fights):
// the dead name every stair up or down and the way out on this level, marking them on the automap
// without mapping the passages, and give the way to the nearest.
import { cellKey, type Cell } from '../../rules/grid.ts';
import type { GameData } from '../character/context.ts';
import { levelOf } from '../dungeon/levels.ts';
import { nearestTo, plural, wayTo } from './skull-locate.ts';
import type { World } from './types.ts';

export type StairsKind = 'out' | 'up' | 'down';

/** A stair on a level: the way out to the surface, or stairs up or down. */
export interface Stair {
  at: Cell;
  kind: StairsKind;
}

type Underground = NonNullable<World['dungeon']>;

/** Every stair and way out to the surface on the party's level, row by row from the north-west. */
export function stairsOf(data: GameData, s: Underground): Stair[] {
  const { level, map } = levelOf(data, s.dungeon, s.level);
  const out = new Set(level.links.filter((l) => 'surface' in l.to).map((l) => cellKey(l.at)));
  const found: Stair[] = [];
  for (let y = 0; y < map.height; y++)
    for (let x = 0; x < map.width; x++) {
      // A square linked to the surface is the way out whatever it is, as on the automap.
      const kind = out.has(cellKey({ x, y })) ? 'out' : map.cell({ x, y });
      if (kind === 'out' || kind === 'up' || kind === 'down') found.push({ at: { x, y }, kind });
    }
  return found;
}

const NAMES: Record<StairsKind, string> = {
  out: 'the way out',
  up: 'a stair up',
  down: 'a stair down',
};

/** Answers where the level's stairs lie, marking every one on the automap. */
export function locateStairs(w: World, data: GameData): string {
  const s = w.dungeon as Underground;
  const stairs = stairsOf(data, s);
  if (stairs.length === 0) return 'The dead know of no stairs on this level.';
  s.stairs[s.level] = stairs.map(({ at }) => cellKey(at));
  const near = nearestTo(s.at, stairs);
  const [name, way] = [NAMES[near.kind], wayTo(s.at, near.at)];
  if (stairs.length === 1) return `The dead say ${name} lies ${way}.`;
  const all = plural(stairs.length, 'stair');
  return `The dead tell of ${all} on this level; the nearest, ${name}, lies ${way}.`;
}

/** The stairs Query the Skull has marked on this level's automap, seen or not. */
export function locatedStairs(
  w: World,
  data: GameData,
): (Cell & { key: string; kind: StairsKind })[] {
  const s = w.dungeon;
  if (!s) return [];
  const named = new Set(s.stairs[s.level]);
  return stairsOf(data, s)
    .filter(({ at }) => named.has(cellKey(at)))
    .map(({ at, kind }) => ({ key: cellKey(at), x: at.x, y: at.y, kind }));
}
