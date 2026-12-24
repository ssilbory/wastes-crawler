// The overland map's hexes and how it opens: on what the party knows, centered on the party.
import { useMemo } from 'preact/hooks';
import { foundSitesIn } from '../../game/world/hidden-sites.ts';
import { route } from '../../game/world/plans.ts';
import type { RegionMap } from '../../game/world/region.ts';
import type { World } from '../../game/world/types.ts';
import { entrancesIn } from '../../game/dungeon/ruins.ts';
import { grovesHere } from '../../game/world/groves.ts';
import { hexCells, mapPixels } from '../../render/hex-view.ts';
import { knownBounds, mapDisplay } from '../../render/map-zoom.ts';
import { questPlaces, revealedHexes } from '../../render/quest-view.ts';
import { campMarkers } from '../../render/siege-view.ts';
import { data } from '../builder/data.ts';
import { HEX_SIZE } from './HexMap.tsx';
import { travelForm } from './trip.ts';

export function useMapView(
  w: World,
  map: RegionMap,
  version: number,
  westUp: boolean,
  wideOverlandMaps: boolean,
) {
  const { width, height } = mapPixels(map, HEX_SIZE);
  const found = foundSitesIn(w, data, w.region);
  // Ruins found by exploring are ways down like any other.
  const entrances = [
    ...entrancesIn(data, w.region, w.rumors),
    ...found.filter((s) => s.kind === 'ruin'),
  ];
  // The hexes change only with the world, so picking a plan or zooming reuses them.
  const cells = useMemo(
    () =>
      hexCells(
        map,
        w,
        route(w, data),
        HEX_SIZE,
        // A freed captive's home is marked like a quest's goal, and shows through the fog.
        questPlaces(w, data),
        entrances,
        grovesHere(w, data),
        revealedHexes(w, data),
        found.filter((s) => s.kind === 'lair'),
        campMarkers(w, data),
        travelForm(w, data),
      ),
    [w, version],
  );
  const destination = cells.find((c) => c.destination);
  const routeLength = destination ? cells.filter((c) => c.route).length : 0;
  // Zooming in from the whole map closes in on the party.
  const party = cells.find((c) => c.party);
  const partyFocus = party
    ? westUp
      ? { x: 1 - party.cy / height, y: party.cx / width }
      : { x: party.cx / width, y: party.cy / height }
    : null;
  const display = mapDisplay({ width, height }, wideOverlandMaps, westUp);
  // It opens on what the party knows, with a few hexes of fog about it, not the whole chart.
  const bounds = knownBounds(cells, { width, height }, HEX_SIZE * 3);
  const known =
    westUp && bounds
      ? { x0: 1 - bounds.y1, x1: 1 - bounds.y0, y0: bounds.x0, y1: bounds.x1 }
      : bounds;
  return { cells, destination, routeLength, partyFocus, display, known, width, height };
}
