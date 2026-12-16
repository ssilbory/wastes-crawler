// The squares of the party's level that its map may show: what can be reached from the stairs, the
// entry, and where links and teleporters set the party down, and what its own digging has opened
// (burrow.ts, stonework.ts). Anything else is solid rock.
import { levelReach } from '../../data/level-reach.ts';
import { ahead, type Cell, type Facing } from '../../rules/grid.ts';
import type { GameData } from '../character/context.ts';
import type { World } from '../world/types.ts';
import { dungeonOf, levelOf } from './levels.ts';

/** The two squares an edge key divides (secrets.ts, edgeKey). */
function besideEdge(key: string): Cell[] {
  const [x, y, side] = key.split(',') as [string, string, Facing];
  const c = { x: Number(x), y: Number(y) };
  return [c, ahead(c, side)];
}

/** The squares of the party's level that aren't solid rock to it. */
export function reachHere(w: World, data: GameData): ReadonlySet<string> {
  const s = w.dungeon as NonNullable<World['dungeon']>;
  const { entry, levels } = dungeonOf(data, s.dungeon);
  const arrivals = [
    entry,
    ...levels.flatMap((l) => [
      ...l.links.flatMap((k) => ('level' in k.to ? [k.to] : [])),
      ...l.specials.flatMap((x) => (x.kind === 'teleporter' ? [x.to] : [])),
    ]),
  ].flatMap((to) => (to.level === s.level ? [to.at] : []));
  const dug = (s.dug[s.level] ?? []).flatMap(besideEdge);
  return levelReach(levelOf(data, s.dungeon, s.level).map, [...arrivals, ...dug, s.at]);
}
