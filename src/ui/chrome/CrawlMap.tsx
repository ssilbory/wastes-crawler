import type { Here } from '../../game/cwn/crawl/levels.ts';
import { automapWindow, type MapWindow } from '../../render/automap-window.ts';
import {
  crawlLegend,
  lockMarks,
  MAP_KEY,
  mapKeyKinds,
  seenSquares,
  seenStairs,
  squareMarks,
} from '../../render/crawl-marks.ts';
import { LEGEND_HEIGHT } from '../../render/map-legend.ts';
import { floorPath, mapLines, wallPath } from '../../render/map-lines.ts';
import type { Cell } from '../../rules/grid.ts';
import { MapKey as Key } from '../world/MapKey.tsx';
import { MapLegend } from '../world/MapLegend.tsx';
import { LockBars, MapMarks } from '../world/MapMarks.tsx';
import { pickSquare } from '../world/map-pick.ts';

/** Map units a square; the map carries it as data-cell-size for the e2e specs. */
export const CRAWL_CELL = 18;
/** The preview's window on the level, in squares, centred on the crew. */
const WINDOW = { width: 9, height: 7 };

/** The key to what the map draws on this level, so it gives away nothing unseen. */
export function MapKey(props: { h: Here }) {
  return <Key kinds={mapKeyKinds(props.h)} table={MAP_KEY} />;
}

/** The part of the full map a phone shows, framing what's seen and following the crew. */
export const crawlWindow = (h: Here): MapWindow =>
  automapWindow(
    { width: h.map.width * CRAWL_CELL, height: h.map.height * CRAWL_CELL, cells: seenSquares(h) },
    h.crawl.at,
    CRAWL_CELL,
  );

/**
 * The squares the crew has seen on this level, with their walls and doors, and the crew. The full
 * map fills the seen squares, marks what's on them, and has a scale and compass under it; a square
 * clicked walks the crew there. The `mini` variant, the preview beside the view, draws the walls
 * and doors in outline, the stairs, marks, and locks the full map draws, and the crew's arrow.
 */
export function CrawlMap(props: {
  h: Here;
  label: string;
  variant?: 'full' | 'mini';
  onPick?: ((cell: Cell) => void) | undefined;
  /** Only this part of the map, with no legend, as a phone shows it. */
  window?: MapWindow | undefined;
}) {
  const { h, onPick, window: part } = props;
  const mini = props.variant === 'mini';
  const squares = seenSquares(h);
  const lines = mapLines(squares, h.map.edge, CRAWL_CELL);
  const stairs = seenStairs(h);
  const marks = squareMarks(h);
  const { x, y } = h.crawl.at;
  const crewOn = (s: Cell) => s.x === x && s.y === y;
  const marked = (s: Cell) => marks.some((m) => m.x === s.x && m.y === s.y);
  const arrow = { n: '▲', e: '▶', s: '▼', w: '◀' }[h.crawl.facing];
  const foes =
    !mini && h.state.net.analyzed.includes(h.crawl.level)
      ? h.level.features.filter(
          (f) =>
            (f.kind === 'foes' || f.kind === 'boss' || (f.kind === 'sentry' && !marked(f.at))) &&
            !h.state.done.includes(`${h.crawl.level}:${f.at.x},${f.at.y}:${f.kind}`),
        )
      : [];
  const width = h.map.width * CRAWL_CELL;
  const height = h.map.height * CRAWL_CELL;
  const box = mini
    ? [
        (x - (WINDOW.width - 1) / 2) * CRAWL_CELL,
        (y - (WINDOW.height - 1) / 2) * CRAWL_CELL,
        WINDOW.width * CRAWL_CELL,
        WINDOW.height * CRAWL_CELL,
      ]
    : part
      ? [part.x - 2, part.y - 2, part.width + 4, part.height + 4]
      : [-2, -2, width + 4, height + LEGEND_HEIGHT + 4];
  return (
    <svg
      class={['crawl-map', mini && 'mini', onPick && 'pickable'].filter(Boolean).join(' ')}
      viewBox={box.join(' ')}
      role="img"
      aria-label={props.label}
      data-cell-size={CRAWL_CELL}
      onClick={onPick && ((e) => pickSquare(e, CRAWL_CELL, h.map.width, h.map.height, onPick))}
    >
      {!mini && <path class="mapped-floor" d={floorPath(squares, CRAWL_CELL)} />}
      <path class="walls" d={wallPath(lines)} />
      {lines
        .filter((l) => l.kind === 'door')
        .map((l) => (
          <line key={l.key} class="door" x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} />
        ))}
      {stairs.map((s) => (
        <g key={`${s.x},${s.y}`} class={`stairs ${s.kind}`}>
          <title>{MAP_KEY[s.kind].title}</title>
          <rect
            x={s.x * CRAWL_CELL + 2}
            y={s.y * CRAWL_CELL + 2}
            width={CRAWL_CELL - 4}
            height={CRAWL_CELL - 4}
          />
          {!crewOn(s) && !marked(s) && (
            <text x={s.x * CRAWL_CELL + CRAWL_CELL / 2} y={s.y * CRAWL_CELL + CRAWL_CELL * 0.75}>
              {MAP_KEY[s.kind].glyph}
            </text>
          )}
        </g>
      ))}
      <LockBars locks={lockMarks(h)} size={CRAWL_CELL} title={MAP_KEY.lock.title} />
      <MapMarks marks={marks} table={MAP_KEY} size={CRAWL_CELL} at={h.crawl.at} />
      {foes.map((f) => (
        <circle
          key={`${f.at.x},${f.at.y}`}
          class="foe"
          cx={f.at.x * CRAWL_CELL + CRAWL_CELL / 2}
          cy={f.at.y * CRAWL_CELL + CRAWL_CELL / 2}
          r={CRAWL_CELL / 4}
        />
      ))}
      <text class="crew" x={x * CRAWL_CELL + CRAWL_CELL / 2} y={y * CRAWL_CELL + CRAWL_CELL * 0.75}>
        {arrow}
      </text>
      {!mini && !part && <MapLegend legend={crawlLegend(h, CRAWL_CELL)} />}
    </svg>
  );
}
