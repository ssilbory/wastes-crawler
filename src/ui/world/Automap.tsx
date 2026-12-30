import { automapLegend, MAP_CELL, type Automap as AutomapData } from '../../render/automap-view.ts';
import { mapPlaces, type MapPlace } from '../../render/automap-places.ts';
import { minimapFeatures } from '../../render/automap-mini.ts';
import { knownWindow, type MapWindow } from '../../render/automap-window.ts';
import { floorPath, wallPath } from '../../render/map-lines.ts';
import { LEGEND_HEIGHT } from '../../render/map-legend.ts';
import { cellKey, type Cell } from '../../rules/grid.ts';
import { MapLegend } from './MapLegend.tsx';
import { MapSymbol } from './MapSymbol.tsx';
import { pickSquare } from './map-pick.ts';

function Place({ place, here, selected }: { place: MapPlace; here: boolean; selected: boolean }) {
  const { lock, entries } = place;
  const icon = entries[0];
  if (!icon) return null;
  const x = lock ? lock.x + (lock.side === 'e' ? 1 : 0.5) : place.x + 0.5;
  const y = lock ? lock.y + (lock.side === 's' ? 1 : 0.5) : place.y + 0.5;
  const r = lock ? 4 : 6;
  return (
    <g transform={`translate(${x * MAP_CELL} ${y * MAP_CELL})`} data-place={place.key}>
      <title>{entries.map((e) => e.title).join(' · ')}</title>
      {here ? (
        <rect class={`under-party mark ${icon.kind}`} x="-6" y="-6" width="12" height="12" rx="2" />
      ) : (
        <svg x={-r} y={-r} width={r * 2} height={r * 2} viewBox="0 0 12 12">
          <rect class="mark-bed" width="12" height="12" rx="2" />
          <MapSymbol entry={icon} />
        </svg>
      )}
      {selected && <path class="map-selection" d="M-7 -3v-4h4M3 -7h4v4M7 3v4H3M-3 7h-4V3" />}
      {entries.length > 1 && <path class="more-marks" d="M4 -8h2v2h2v2H6v2H4v-2H2v-2h2Z" />}
    </g>
  );
}

export function Automap(props: {
  map: AutomapData;
  label: string;
  variant?: 'full' | 'mini';
  onPick?: (cell: Cell) => void;
  onSelect?: (place: MapPlace) => void;
  places?: MapPlace[];
  selected?: string;
  window?: MapWindow | undefined;
  at: Cell;
}) {
  const { map, onPick, window: part } = props;
  const mini = props.variant === 'mini';
  const shown = mini ? minimapFeatures(map) : map;
  const places = props.places ?? mapPlaces({ ...map, furniture: shown.furniture });
  const ordinary = (cell: AutomapData['cells'][number]) =>
    cell.kind === 'floor' || cell.kind === 'npc';
  const box = part ?? knownWindow(map, props.at);
  const height = box.height + (part ? 0 : LEGEND_HEIGHT);
  function pick(e: MouseEvent) {
    const id = (e.target as Element).closest('[data-place]')?.getAttribute('data-place');
    const hit = places.find((p) => p.key === id);
    if (hit) return props.onSelect?.(hit);
    pickSquare(e, MAP_CELL, map.width / MAP_CELL, map.height / MAP_CELL, (cell) => {
      const key = cellKey(cell);
      const place = places.find((p) => p.key === key);
      if (place) props.onSelect?.(place);
      else if (map.cells.some((c) => c.key === key)) onPick?.(cell);
    });
  }
  return (
    <svg
      viewBox={`${box.x - 2} ${box.y - 2} ${box.width + 4} ${height + 4}`}
      role="img"
      aria-label={props.label}
      class={['automap', mini && 'mini', onPick && 'pickable', part && 'windowed']
        .filter(Boolean)
        .join(' ')}
      onClick={onPick && pick}
    >
      {!mini && <path class="mapped-floor" d={floorPath(map.cells.filter(ordinary), MAP_CELL)} />}
      {shown.cells
        .filter((cell) => !ordinary(cell))
        .map((c) => (
          <rect
            key={c.key}
            class={`seen ${c.kind}`}
            x={c.x * MAP_CELL}
            y={c.y * MAP_CELL}
            width={MAP_CELL}
            height={MAP_CELL}
          />
        ))}
      {mini && <path class="wall-outline" d={wallPath(map.lines)} />}
      {map.lines
        .filter((edge) => !mini || edge.kind === 'door')
        .map((l) => (
          <line key={l.key} class={l.kind} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} />
        ))}
      {places.map((p) => (
        <Place
          key={p.key}
          place={p}
          here={p.key === cellKey(props.at)}
          selected={p.key === props.selected}
        />
      ))}
      <polygon class="party" points={map.party} />
      {!part && !mini && (
        <g transform={`translate(${box.x} ${box.y})`}>
          <MapLegend legend={automapLegend(box)} />
        </g>
      )}
    </svg>
  );
}
