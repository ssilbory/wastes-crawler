import type { KeyEntry, LockMark, SquareMark } from '../../render/map-key.ts';
import type { Cell } from '../../rules/grid.ts';

/**
 * A glyph on each marked square, its first kind's, named for all of them. Under the party's own
 * arrow the square is outlined instead, so the arrow stays readable.
 */
export function MapMarks<K extends string>(props: {
  marks: readonly SquareMark<K>[];
  table: Record<K, KeyEntry>;
  size: number;
  at: Cell;
}) {
  const { size, at, table } = props;
  return (
    <>
      {props.marks.map((m) => {
        const kind = m.kinds[0] as K;
        return (
          <g key={`${m.x},${m.y}`} class={`mark ${kind}`}>
            <title>{m.kinds.map((k) => table[k].title).join(', ')}</title>
            {m.x === at.x && m.y === at.y ? (
              <rect
                class="under-party"
                x={m.x * size + 1.5}
                y={m.y * size + 1.5}
                width={size - 3}
                height={size - 3}
              />
            ) : (
              <text x={m.x * size + size / 2} y={m.y * size + size * 0.75}>
                {table[kind].glyph}
              </text>
            )}
          </g>
        );
      })}
    </>
  );
}

/** A bar across each locked door, on the east or south edge of its square. */
export function LockBars(props: { locks: readonly LockMark[]; size: number; title: string }) {
  const { size } = props;
  return (
    <>
      {props.locks.map(({ x, y, side }) => (
        <g key={`${x},${y},${side}`} class="mark lock">
          <title>{props.title}</title>
          <rect
            {...(side === 'e'
              ? { x: (x + 1) * size - 2, y: y * size + size / 4, width: 4, height: size / 2 }
              : { x: x * size + size / 4, y: (y + 1) * size - 2, width: size / 2, height: 4 })}
          />
        </g>
      ))}
    </>
  );
}
