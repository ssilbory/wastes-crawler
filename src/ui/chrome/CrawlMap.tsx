import type { Here } from '../../game/cwn/crawl/levels.ts';
import {
  lockMarks,
  MAP_KEY,
  mapKeyKinds,
  seenSquares,
  seenStairs,
  squareMarks,
  type LockMark,
  type MarkKind,
} from '../../render/crawl-marks.ts';

const CELL = 18;
/** The preview's window on the level, in squares, centred on the crew. */
const WINDOW = { width: 9, height: 7 };

/** The key to what the map draws on this level, so it gives away nothing unseen. */
export function MapKey(props: { h: Here }) {
  const kinds = mapKeyKinds(props.h);
  if (!kinds.length) return null;
  return (
    <p class="crawl-map-key">
      {kinds.map((k) => `${MAP_KEY[k].glyph} ${MAP_KEY[k].title.toLowerCase()}`).join(' · ')}
    </p>
  );
}

/** A bar across a locked door, on the east or south edge of its square. */
function LockBar(props: { lock: LockMark }) {
  const { x, y, side } = props.lock;
  const across = { x: x * CELL + CELL / 4, y: y * CELL + CELL / 4 };
  const bar =
    side === 'e'
      ? { x: (x + 1) * CELL - 2, y: across.y, width: 4, height: CELL / 2 }
      : { x: across.x, y: (y + 1) * CELL - 2, width: CELL / 2, height: 4 };
  return (
    <g class="mark lock">
      <title>{MAP_KEY.lock.title}</title>
      <rect {...bar} />
    </g>
  );
}

/**
 * The squares the crew has seen on this level, with their walls, and the crew. `linesOnly` draws
 * just the walls, stairs, and the crew's arrow, for the corner preview over the view.
 */
export function CrawlMap(props: { h: Here; label: string; linesOnly?: boolean }) {
  const { h, linesOnly } = props;
  const lines: string[] = [];
  const squares = seenSquares(h);
  for (const c of squares) {
    const { x, y } = c;
    const X = x * CELL;
    const Y = y * CELL;
    if (h.map.edge(c, 'n') !== 'open') lines.push(`M${X} ${Y}h${CELL}`);
    if (h.map.edge(c, 's') !== 'open') lines.push(`M${X} ${Y + CELL}h${CELL}`);
    if (h.map.edge(c, 'w') !== 'open') lines.push(`M${X} ${Y}v${CELL}`);
    if (h.map.edge(c, 'e') !== 'open') lines.push(`M${X + CELL} ${Y}v${CELL}`);
  }
  const stairs = seenStairs(h);
  const marks = linesOnly ? [] : squareMarks(h);
  const locks = linesOnly ? [] : lockMarks(h);
  const { x, y } = h.crawl.at;
  const crewOn = (s: { x: number; y: number }) => s.x === x && s.y === y;
  const marked = (s: { x: number; y: number }) => marks.some((m) => m.x === s.x && m.y === s.y);
  const arrow = { n: '▲', e: '▶', s: '▼', w: '◀' }[h.crawl.facing];
  const foes =
    !linesOnly && h.state.net.analyzed.includes(h.crawl.level)
      ? h.level.features.filter(
          (f) =>
            (f.kind === 'foes' || f.kind === 'boss' || (f.kind === 'sentry' && !marked(f.at))) &&
            !h.state.done.includes(`${h.crawl.level}:${f.at.x},${f.at.y}:${f.kind}`),
        )
      : [];
  const box = linesOnly
    ? [
        (x - (WINDOW.width - 1) / 2) * CELL,
        (y - (WINDOW.height - 1) / 2) * CELL,
        WINDOW.width * CELL,
        WINDOW.height * CELL,
      ]
    : [-2, -2, h.map.width * CELL + 4, h.map.height * CELL + 4];
  return (
    <svg
      class={linesOnly ? 'crawl-map lines-only' : 'crawl-map'}
      viewBox={box.join(' ')}
      role="img"
      aria-label={props.label}
    >
      {!linesOnly &&
        squares.map((s) => (
          <rect key={`${s.x},${s.y}`} x={s.x * CELL} y={s.y * CELL} width={CELL} height={CELL} />
        ))}
      <path d={lines.join('')} />
      {stairs.map((s) => (
        <g key={`${s.x},${s.y}`} class={`stairs ${s.kind}`}>
          <title>{MAP_KEY[s.kind].title}</title>
          <rect x={s.x * CELL + 2} y={s.y * CELL + 2} width={CELL - 4} height={CELL - 4} />
          {!crewOn(s) && !marked(s) && (
            <text x={s.x * CELL + CELL / 2} y={s.y * CELL + CELL * 0.75}>
              {MAP_KEY[s.kind].glyph}
            </text>
          )}
        </g>
      ))}
      {locks.map((l) => (
        <LockBar key={`${l.x},${l.y},${l.side}`} lock={l} />
      ))}
      {marks.map((m) => {
        const [kind] = m.kinds as [MarkKind];
        return (
          <g key={`${m.x},${m.y}`} class={`mark ${kind}`}>
            <title>{m.kinds.map((k) => MAP_KEY[k].title).join(', ')}</title>
            {crewOn(m) ? (
              <rect
                class="under-crew"
                x={m.x * CELL + 1.5}
                y={m.y * CELL + 1.5}
                width={CELL - 3}
                height={CELL - 3}
              />
            ) : (
              <text x={m.x * CELL + CELL / 2} y={m.y * CELL + CELL * 0.75}>
                {MAP_KEY[kind].glyph}
              </text>
            )}
          </g>
        );
      })}
      {foes.map((f) => (
        <circle
          key={`${f.at.x},${f.at.y}`}
          class="foe"
          cx={f.at.x * CELL + CELL / 2}
          cy={f.at.y * CELL + CELL / 2}
          r={CELL / 4}
        />
      ))}
      <text x={x * CELL + CELL / 2} y={y * CELL + CELL * 0.75}>
        {arrow}
      </text>
    </svg>
  );
}
