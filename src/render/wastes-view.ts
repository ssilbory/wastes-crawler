// Read-only drawing data for a Chrome Wastes map: the same hex cells the overland map draws
// (hex-view.ts), from the wastes' own terrain, fog, sites, highways, and the rig.
import type { WastesContent, WastesSite, WastesWorld } from '../data/schemas/cwn/index.ts';
import { rigHex } from '../game/cwn/wastes/party.ts';
import { viewOf } from '../game/cwn/wastes/map.ts';
import { unspentWrecks } from '../game/cwn/wastes/wrecks.ts';
import { hexKey, type Hex } from '../rules/hex.ts';
import { hexCenter, hexPoints, type HexCell } from './hex-view.ts';

/** What the map calls a wreck still holding fuel. */
export const WRECK = 'A wreck to siphon';

export interface WastesCell extends HexCell {
  /** The map glyph distinguishes terrain that shares fantasy art. */
  glyph: string | null;
  /** A town, gate, or crawl site, or a raider camp the crew has bought the lead to. */
  siteKind: WastesSite['kind'] | 'hideout' | null;
  /** The rig stands parked here, with some of the crew or all of it on foot. */
  rig: boolean;
}

export function wastesCells(
  w: WastesWorld,
  content: WastesContent,
  route: readonly Hex[],
  destination: Hex | null,
  size: number,
  /** The names of the jobs that lead to each hex here (job-view.ts). */
  jobs: ReadonlyMap<string, string> = new Map(),
  /** The settlements here to find the next jobs in (next-jobs.ts), named even under fog. */
  work: ReadonlyMap<string, string> = new Map(),
): WastesCell[] {
  const view = viewOf(content, w.map);
  const seen = new Set(w.explored[w.map] ?? []);
  const onRoute = new Set(route.map(hexKey));
  const wrecks = unspentWrecks(content, w);
  const parked = w.away ? hexKey(rigHex(w)) : null;
  // Bought leads show their camps, fog or not.
  const camps = new Map(
    view.map.hideouts.filter((h) => w.leads.includes(h.id)).map((h) => [hexKey(h), h]),
  );
  const cells: WastesCell[] = [];
  for (let row = 0; row < view.height; row++) {
    for (let col = 0; col < view.width; col++) {
      const h = { col, row };
      const key = hexKey(h);
      const known = seen.has(key);
      const job = jobs.get(key) ?? null;
      const offer = work.get(key) ?? null;
      const terrain = view.terrain(h);
      // Boss sites stay off the map until the ladder's intel shows them.
      const found = view.site(h);
      const hidden =
        found?.hiddenUntil !== undefined && !w.ladder.beaten.includes(found.hiddenUntil);
      const camp = camps.get(key);
      const taken = camp && w.hideouts[camp.id]?.taken ? ', taken' : '';
      const site = camp
        ? `${camp.name}${taken}`
        : (known || offer) && !hidden
          ? (found?.name ?? null)
          : null;
      const { x, y } = hexCenter(h, size);
      cells.push({
        key,
        col,
        row,
        points: hexPoints(h, size),
        cx: x,
        cy: y,
        glyph: known ? terrain.glyph : null,
        siteKind: camp ? 'hideout' : site && found ? found.kind : null,
        terrain: known ? terrain.art : null,
        terrainName: known ? terrain.name : null,
        label: [
          `${site ?? (known ? terrain.name : 'Unexplored')} (${key})`,
          ...(known && job ? [job] : []),
          ...(offer ? [offer] : []),
          ...(parked === key ? ['the rig is parked here'] : []),
        ].join(', '),
        road: known && view.danger(h) === 'road',
        visited: known,
        site,
        rig: parked === key,
        party: key === hexKey(w.position),
        destination: destination !== null && key === hexKey(destination),
        route: onRoute.has(key),
        quest: job !== null,
        questName: job,
        questLabel: 'Job',
        work: offer,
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
