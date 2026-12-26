// Read-only drawing data for the overland map: flat-topped hexes in odd-q layout
// (src/rules/hex.ts), fog over unseen hexes, sites, the party, and the planned route.
import type { MarkerFigure } from '../data/schemas/index.ts';
import { knownHexes, type RegionMap } from '../game/world/region.ts';
import type { World } from '../game/world/types.ts';
import { hexKey, type Hex } from '../rules/hex.ts';

/** How the party gets about: on its own feet, all of it riding, or aboard a coach. */
export type TravelForm = 'foot' | 'coach' | MarkerFigure;

export interface HexCell {
  key: string;
  col: number;
  row: number;
  /** SVG polygon points. */
  points: string;
  cx: number;
  cy: number;
  /** Terrain id, or null under fog. */
  terrain: string | null;
  /** The terrain's name, for the map's tooltip, or null under fog. */
  terrainName: string | null;
  label: string;
  road: boolean;
  visited: boolean;
  site: string | null;
  party: boolean;
  /** How the party travels, on the hex where it stands. */
  form?: TravelForm | undefined;
  /** How the party travels, on the hex it is setting off from. */
  leaving?: TravelForm;
  /** At the screen's left edge, where a town has little room to step aside. */
  atEdge?: boolean;
  destination: boolean;
  route: boolean;
  /** A quest step waits here; shown even under fog, since the giver said where. */
  quest: boolean;
  /** What waits here by name (quest-view.ts's questPlaces), for the tooltip, or null. */
  questName: string | null;
  /** The type of work at this hex, for a game mode with a different name for quest steps. */
  questLabel?: string;
  /** Work to be found at a settlement here, shown even under fog, on a Chrome Wastes map. */
  work?: string | null;
  /** A dungeon entrance's name, once the hex is known or a rumor has told of it. */
  dungeon: string | null;
  /** A tavern rumor already heard about this entrance. */
  rumor?: boolean;
  /** A road off the map, once the hex is known (Phase 12). */
  exit: string | null;
  /** A grove of walking trees not yet cleared, once the hex is known. */
  grove: string | null;
  /** A lair found by exploring and not yet cleared (hidden-sites.ts). */
  lair: string | null;
  /** A besieging army's camp (Phase 23a), shown even under fog, since word of the siege spreads. */
  camp: string | null;
  /** A roadside wreck not yet siphoned, on a Chrome Wastes map, once the hex is known. */
  wreck?: string | null;
  /** The crew's rig stands parked here, on a Chrome Wastes map. */
  rig?: boolean;
}

const SQRT3 = Math.sqrt(3);

export function hexCenter(h: Hex, size: number): { x: number; y: number } {
  return {
    x: size + size * 1.5 * h.col,
    y: (size * SQRT3) / 2 + size * SQRT3 * (h.row + (h.col % 2) * 0.5),
  };
}

export function hexPoints(h: Hex, size: number): string {
  const { x, y } = hexCenter(h, size);
  return Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI / 3) * i;
    return `${(x + size * Math.cos(angle)).toFixed(1)},${(y + size * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');
}

export function mapPixels(map: RegionMap, size: number): { width: number; height: number } {
  return {
    width: Math.ceil(size * 1.5 * (map.width - 1) + size * 2),
    height: Math.ceil(size * SQRT3 * (map.height + 0.5)),
  };
}

export function hexCells(
  map: RegionMap,
  w: World,
  routeHexes: Hex[],
  size: number,
  /** Quest goals, named when the caller knows what waits there. */
  questHexes: readonly (Hex & { name?: string })[] = [],
  entrances: readonly (Hex & { name: string; heard?: boolean })[] = [],
  groves: readonly (Hex & { name: string })[] = [],
  /** Hexes the party knows of without having seen them, such as a freed captive's home. */
  revealed: readonly Hex[] = [],
  /** Lairs found by exploring and not yet cleared. */
  lairs: readonly (Hex & { name: string })[] = [],
  /** Besieging armies' camps. */
  camps: readonly (Hex & { name: string })[] = [],
  form: TravelForm = 'foot',
): HexCell[] {
  const tents = new Map(camps.map((c) => [hexKey(c), c.name]));
  const dens = new Map(lairs.map((l) => [hexKey(l), l.name]));
  const quests = new Map<string, string[]>();
  for (const q of questHexes)
    quests.set(hexKey(q), [...(quests.get(hexKey(q)) ?? []), ...(q.name ? [q.name] : [])]);
  const ways = new Map(entrances.map((e) => [hexKey(e), e]));
  const woods = new Map(groves.map((g) => [hexKey(g), g.name]));
  const seen = knownHexes(map, w);
  for (const h of revealed) seen.add(hexKey(h));
  const onRoute = new Set(routeHexes.map(hexKey));
  const cells: HexCell[] = [];
  for (let row = 0; row < map.height; row++) {
    for (let col = 0; col < map.width; col++) {
      const h = { col, row };
      const key = hexKey(h);
      const known = seen.has(key);
      const terrain = map.terrainAt(h);
      const site = known ? (map.siteAt(h)?.name ?? null) : null;
      const { x, y } = hexCenter(h, size);
      cells.push({
        key,
        col,
        row,
        points: hexPoints(h, size),
        cx: x,
        cy: y,
        terrain: known ? terrain.id : null,
        terrainName: known ? terrain.name : null,
        label: known ? `${site ?? terrain.name} (${key})` : `Unexplored (${key})`,
        road: known && map.dangerAt(h) === 'road',
        visited: w.visited.has(key),
        site,
        party: key === hexKey(w.position),
        form: key === hexKey(w.position) ? form : undefined,
        destination: w.destination !== null && key === hexKey(w.destination),
        route: onRoute.has(key),
        quest: quests.has(key),
        questName: quests.get(key)?.join('; ') || null,
        rumor: ways.get(key)?.heard === true,
        dungeon: known || ways.get(key)?.heard ? (ways.get(key)?.name ?? null) : null,
        exit: known ? (map.exitAt(h)?.name ?? null) : null,
        grove: known ? (woods.get(key) ?? null) : null,
        lair: dens.get(key) ?? null,
        camp: tents.get(key) ?? null,
      });
    }
  }
  return cells;
}

/**
 * What the land layers draw from: each known hex's terrain, whether it is visited, a road, a
 * town or a landmark that clears the centre for its icon. Party moves, route changes
 * and new light leave the land alone.
 */
export function landSignature(cells: HexCell[]): string {
  return cells
    .filter((c) => c.terrain)
    .map(
      (c) =>
        `${c.key}:${c.terrain}${c.visited ? 'v' : ''}${c.road ? 'r' : ''}:${c.site ?? ''}:${c.dungeon ?? ''}:${c.grove ?? ''}`,
    )
    .join('|');
}

const PLACES = ['site', 'dungeon', 'grove', 'lair', 'camp', 'exit', 'wreck'] as const;
export type PlaceIcon = 'town' | 'party' | Exclude<(typeof PLACES)[number], 'site'>;
/** The drawing an icon uses: the party has one for each way it travels. */
export type PlaceArt = PlaceIcon | Exclude<TravelForm, 'foot'>;

export const partyArt = (form: TravelForm = 'foot'): PlaceArt => (form === 'foot' ? 'party' : form);

/** Where the party's marker stands beside a landmark, in hex sizes from the middle. */
const BESIDE = 0.49;
/** How far apart a town and the party stand, in hex sizes, so that neither covers the other. */
const apart = (form: TravelForm = 'foot') => (form === 'foot' ? 1.05 : 1.33);
/** The furthest left a town moves at the screen's left edge without leaving the map. */
const EDGE = -0.34;

/** How far landmarks step aside: for a party in town, or one just setting off from it. */
function stepAside(c: HexCell): number {
  if (!c.party && !c.leaving) return 0;
  if (!c.site) return -0.32;
  const dx = BESIDE - apart(c.form ?? c.leaving);
  return c.atEdge ? Math.max(dx, EDGE) : dx;
}

/** Both renderers leave the lower edge for badges. Step aside for the traveler only when sharing. */
export function placeIcons(c: HexCell) {
  const icons: { kind: PlaceIcon; art: PlaceArt; dx: number; dy: number; name: string }[] = [];
  const dy = c.quest || c.rumor ? -0.12 : 0.04;
  const aside = stepAside(c);
  for (const key of PLACES) {
    const name = c[key];
    const kind = key === 'site' ? 'town' : key;
    if (name) icons.push({ kind, art: kind, dx: aside, dy, name });
  }
  const party = { kind: 'party', art: partyArt(c.form), name: 'Party' } as const;
  // In town the marker stands lower, clear of the name above it.
  if (c.party && c.site) icons.push({ ...party, dx: aside + apart(c.form ?? c.leaving), dy: 0.22 });
  else if (c.party) icons.push({ ...party, dx: icons.length ? BESIDE : 0, dy });
  return icons;
}

/** How far a hex's badges move, in hex sizes, to stay under a town that has stepped aside. */
export const badgeAside = (c: HexCell): number => (c.site ? stepAside(c) : 0);

/**
 * The towns as the map shows them: those at the screen's left edge marked, which is the last row
 * when west is up, and the one a trip sets off from still aside until its marker has gone.
 */
export function townsAsShown(
  cells: readonly HexCell[],
  westUp: boolean,
  trip?: { path: readonly Hex[]; form: TravelForm } | null,
): HexCell[] {
  const last = cells.at(-1)?.row;
  const start = trip?.path[0];
  return cells.map((c) => {
    if (!c.site) return c;
    const left = trip && !c.party && c.col === start?.col && c.row === start.row;
    const atEdge = westUp ? c.row === last : c.col === 0;
    return { ...c, atEdge, ...(left && { leaving: trip.form }) };
  });
}
