import {
  automapLegend,
  GROUP_ART,
  LOCATED_ART,
  MAP_CELL,
  type Automap as AutomapData,
} from '../../render/automap-view.ts';
import { AUTOMAP_KEY } from '../../render/automap-marks.ts';
import { minimapFeatures } from '../../render/automap-mini.ts';
import { furnitureParts } from '../../render/furniture-art.ts';
import type { MapWindow } from '../../render/automap-window.ts';
import { floorPath, wallPath } from '../../render/map-lines.ts';
import { LEGEND_HEIGHT } from '../../render/map-legend.ts';
import type { Cell } from '../../rules/grid.ts';
import { MapLegend } from './MapLegend.tsx';
import { LockBars, MapMarks } from './MapMarks.tsx';
import { pickSquare } from './map-pick.ts';

/**
 * The dungeon automap: the cells seen on this level, their walls and doors, the stairs, traps,
 * locks, and chests marked, magic sensed, what the dead have located, groups seen standing in
 * their cells, and the party's arrow, with a scale and a compass under it (docs/presentation-plan.md,
 * V4). The `mini` variant, beside the view, draws the walls and doors in outline, the found fixed
 * features (automap-mini.ts), and the party's arrow.
 */
export function Automap(props: {
  map: AutomapData;
  label: string;
  variant?: 'full' | 'mini';
  /** A square clicked, to walk to (useWalk.ts). */
  onPick?: ((cell: Cell) => void) | undefined;
  /** Only this part of the map, with no legend, as a phone shows it (automap-window.ts). */
  window?: MapWindow | undefined;
  /** The party's square, so a mark there gives way to its arrow. */
  at: Cell;
}) {
  const { map, onPick, window: part } = props;
  const mini = props.variant === 'mini';
  const shown = mini ? minimapFeatures(map) : map;
  const ordinary = (cell: AutomapData['cells'][number]) =>
    cell.kind === 'floor' || cell.kind === 'npc';
  const box = part
    ? `${part.x - 2} ${part.y - 2} ${part.width + 4} ${part.height + 4}`
    : `-2 -2 ${map.width + 4} ${map.height + LEGEND_HEIGHT + 4}`;
  return (
    <svg
      viewBox={box}
      role="img"
      aria-label={props.label}
      class={['automap', mini && 'mini', onPick && 'pickable', part && 'windowed']
        .filter(Boolean)
        .join(' ')}
      onClick={
        onPick &&
        ((e) => pickSquare(e, MAP_CELL, map.width / MAP_CELL, map.height / MAP_CELL, onPick))
      }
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
      {!mini &&
        map.sensed.map((c) => (
          <circle
            key={c.key}
            class="sensed"
            cx={(c.x + 0.5) * MAP_CELL}
            cy={(c.y + 0.5) * MAP_CELL}
            r={MAP_CELL * 0.25}
          >
            <title>A working of magic</title>
          </circle>
        ))}
      {shown.located.map((m) => (
        <svg
          key={m.key}
          class={`located ${m.what}`}
          x={m.x * MAP_CELL + 2}
          y={m.y * MAP_CELL + 2}
          width={MAP_CELL - 4}
          height={MAP_CELL - 4}
          viewBox="0 0 12 12"
        >
          <title>{LOCATED_ART[m.what].title}</title>
          <path d={LOCATED_ART[m.what].d} fill-rule="evenodd" />
        </svg>
      ))}
      {!mini &&
        map.furniture.map((f) => (
          <svg
            key={f.key}
            class={`furniture ${f.kind}`}
            x={f.x * MAP_CELL + 2}
            y={f.y * MAP_CELL + 2}
            width={MAP_CELL - 4}
            height={MAP_CELL - 4}
            viewBox="0 0 48 48"
          >
            <title>{f.kind}</title>
            {furnitureParts(f.kind).map((p, i) => (
              <path
                key={i}
                class={p.kind}
                d={p.d}
                stroke-width={p.kind === 'fill' ? undefined : p.width}
              />
            ))}
          </svg>
        ))}
      {!mini &&
        map.groups.map((g) => (
          <svg
            key={g.key}
            class="group"
            x={g.x * MAP_CELL + 2}
            y={g.y * MAP_CELL + 2}
            width={MAP_CELL - 4}
            height={MAP_CELL - 4}
            viewBox="0 0 12 12"
          >
            <title>{g.title}</title>
            <path d={GROUP_ART} />
          </svg>
        ))}
      <LockBars locks={shown.locks} size={MAP_CELL} title={AUTOMAP_KEY.lock.title} />
      <MapMarks marks={shown.marks} table={AUTOMAP_KEY} size={MAP_CELL} at={props.at} />
      <polygon class="party" points={map.party} />
      {!part && !mini && <MapLegend legend={automapLegend(map)} />}
    </svg>
  );
}
