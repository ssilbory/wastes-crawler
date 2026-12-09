import type { Here } from '../../game/cwn/crawl/levels.ts';

const CELL = 18;
/** The preview's window on the level, in squares, centred on the crew. */
const WINDOW = { width: 9, height: 7 };

/**
 * The squares the crew has seen on this level, with their walls, and the crew. `linesOnly` draws
 * just the walls and the crew's arrow, for the corner preview over the view.
 */
export function CrawlMap(props: { h: Here; label: string; linesOnly?: boolean }) {
  const { h, linesOnly } = props;
  const seen = new Set(h.crawl.seen[h.crawl.level] ?? []);
  const lines: string[] = [];
  const squares: { x: number; y: number }[] = [];
  for (const key of seen) {
    const [x, y] = key.split(',').map(Number) as [number, number];
    squares.push({ x, y });
    const c = { x, y };
    const X = x * CELL;
    const Y = y * CELL;
    if (h.map.edge(c, 'n') !== 'open') lines.push(`M${X} ${Y}h${CELL}`);
    if (h.map.edge(c, 's') !== 'open') lines.push(`M${X} ${Y + CELL}h${CELL}`);
    if (h.map.edge(c, 'w') !== 'open') lines.push(`M${X} ${Y}v${CELL}`);
    if (h.map.edge(c, 'e') !== 'open') lines.push(`M${X + CELL} ${Y}v${CELL}`);
  }
  const { x, y } = h.crawl.at;
  const arrow = { n: '▲', e: '▶', s: '▼', w: '◀' }[h.crawl.facing];
  const foes =
    !linesOnly && h.state.net.analyzed.includes(h.crawl.level)
      ? h.level.features.filter(
          (f) =>
            (f.kind === 'foes' || f.kind === 'boss' || f.kind === 'sentry') &&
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
