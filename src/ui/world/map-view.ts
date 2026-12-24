// The overland map's hexes and how it opens: on what the party knows, centered on the party.
import { useMemo } from 'preact/hooks';
import { foundSitesIn } from '../../game/world/hidden-sites.ts';
import { route } from '../../game/world/plans.ts';
import type { RegionMap } from '../../game/world/region.ts';
import type { World } from '../../game/world/types.ts';
import { entrancesIn } from '../../game/dungeon/ruins.ts';
import { grovesHere } from '../../game/world/groves.ts';
import { hexCells, mapPixels } from '../../render/hex-view.ts';
import { knownBounds, mapDisplay, type MapBounds } from '../../render/map-zoom.ts';
import { questPlaces, revealedHexes } from '../../render/quest-view.ts';
import { campMarkers } from '../../render/siege-view.ts';
import { MARKER_REACH, markerSpot } from '../../render/travel-motion.ts';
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
  const turned = (b: MapBounds): MapBounds =>
    westUp ? { x0: 1 - b.y1, x1: 1 - b.y0, y0: b.x0, y1: b.x1 } : b;
  const spot = party && markerSpot(party, HEX_SIZE, westUp);
  // The marker, and the middle of its hex, for bringing a trip's end into view.
  const partyStop =
    spot && partyFocus
      ? {
          mark: turned({
            x0: (spot.x - MARKER_REACH) / width,
            x1: (spot.x + MARKER_REACH) / width,
            y0: (spot.y - MARKER_REACH) / height,
            y1: (spot.y + MARKER_REACH) / height,
          }),
          centre: partyFocus,
        }
      : null;
  const display = mapDisplay({ width, height }, wideOverlandMaps, westUp);
  // It opens on what the party knows, with a few hexes of fog about it, not the whole chart.
  const bounds = knownBounds(cells, { width, height }, HEX_SIZE * 3);
  const known = bounds && turned(bounds);
  return { cells, destination, routeLength, partyFocus, partyStop, display, known, width, height };
}
