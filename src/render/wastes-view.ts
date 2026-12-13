// Read-only drawing data for a Chrome Wastes map: the same hex cells the overland map draws
// (hex-view.ts), from the wastes' own terrain, fog, sites, highways, and the rig.
import type { WastesContent, WastesWorld } from '../data/schemas/cwn/index.ts';
import { contractObjective } from '../game/cwn/wastes/contract.ts';
import { viewOf } from '../game/cwn/wastes/map.ts';
import { unspentWrecks } from '../game/cwn/wastes/wrecks.ts';
import { hexKey, type Hex } from '../rules/hex.ts';
import { hexCenter, hexPoints, type HexCell } from './hex-view.ts';

/** What the map calls a wreck still holding fuel. */
export const WRECK = 'A wreck to siphon';

export function wastesCells(
  w: WastesWorld,
  content: WastesContent,
  route: readonly Hex[],
  destination: Hex | null,
  size: number,
): HexCell[] {
  const view = viewOf(content, w.map);
  const seen = new Set(w.explored[w.map] ?? []);
  const onRoute = new Set(route.map(hexKey));
  const target = contractObjective(content, w)?.place;
  const targetKey = target?.map.id === w.map ? hexKey(target.site) : null;
  const wrecks = unspentWrecks(content, w);
  const cells: HexCell[] = [];
  for (let row = 0; row < view.height; row++) {
    for (let col = 0; col < view.width; col++) {
      const h = { col, row };
      const key = hexKey(h);
      const known = seen.has(key);
      const terrain = view.terrain(h);
      // Boss sites stay off the map until the ladder's intel shows them.
      const found = view.site(h);
      const hidden =
        found?.hiddenUntil !== undefined && !w.ladder.beaten.includes(found.hiddenUntil);
      const site = known && !hidden ? (found?.name ?? null) : null;
      const { x, y } = hexCenter(h, size);
      cells.push({
        key,
        col,
        row,
        points: hexPoints(h, size),
        cx: x,
        cy: y,
        terrain: known ? terrain.art : null,
        terrainName: known ? terrain.name : null,
        label: known
          ? `${site ?? terrain.name} (${key})${key === targetKey ? `, ${content.contract.name}` : ''}`
          : `Unexplored (${key})`,
        road: known && view.danger(h) === 'road',
        visited: known,
        site,
        party: key === hexKey(w.position),
        destination: destination !== null && key === hexKey(destination),
        route: onRoute.has(key),
        quest: key === targetKey,
        questName: key === targetKey ? content.contract.name : null,
        questLabel: 'Contract',
        dungeon: null,
        exit: known ? (view.exit(h)?.name ?? null) : null,
        grove: null,
        lair: null,
        camp: null,
        wreck: known && wrecks.has(key) ? WRECK : null,
      });
    }
  }
  return cells;
}

/** The map's size in pixels, as the overland map lays hexes out. */
export function wastesPixels(
  content: WastesContent,
  mapId: string,
  size: number,
): { width: number; height: number } {
  const view = viewOf(content, mapId);
  return {
    width: Math.ceil(size * 1.5 * (view.width - 1) + size * 2),
    height: Math.ceil(size * Math.sqrt(3) * (view.height + 0.5)),
  };
}
