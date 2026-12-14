import type { VNode } from 'preact';
import { useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { WastesCell } from '../../render/wastes-view.ts';
import { hexKey, type Hex } from '../../rules/hex.ts';

const SETTLE = 320;
const PUFF_INTERVAL = 45;

function parked(cell: WastesCell, westUp: boolean) {
  const shared = cell.site || cell.exit || cell.wreck;
  const offset = shared ? 7 : 0;
  return {
    x: cell.cx + (westUp ? offset : 0),
    y: cell.cy + (westUp ? 0 : offset),
    scale: shared ? 0.88 : 1,
  };
}

// Round the bends through the same edge midpoints as the highway in hex-art.ts.
function course(cells: WastesCell[], trail: Hex[], westUp: boolean) {
  const byKey = new Map(cells.map((c) => [c.key, c]));
  const stops = trail.map((h) => byKey.get(hexKey(h)) as WastesCell);
  const first = parked(stops[0] as WastesCell, westUp);
  const last = stops.at(-1) as WastesCell;
  const end = parked(last, westUp);
  let d = `M${first.x} ${first.y}`;
  for (let i = 1; i < stops.length; i++) {
    const a = stops[i - 1] as WastesCell;
    const b = stops[i] as WastesCell;
    d += i === 1 ? 'L' : `Q${a.cx} ${a.cy} `;
    d += `${(a.cx + b.cx) / 2} ${(a.cy + b.cy) / 2}`;
  }
  d += `L${end.x} ${end.y}`;
  return { first, end, last, d, duration: Math.min(1180, 180 + 155 * (trail.length - 1)) };
}

// Ease into and out of a steady cruising speed.
function distanceAt(t: number) {
  const ramp = 0.15;
  const speed = 1 / (1 - ramp);
  if (t < ramp) return (speed * t * t) / (2 * ramp);
  if (t > 1 - ramp) return 1 - (speed * (1 - t) * (1 - t)) / (2 * ramp);
  return speed * (t - ramp / 2);
}

interface Frame {
  elapsed: number;
  x: number;
  y: number;
  left: boolean;
  dust: { born: number; x: number; y: number }[];
}

/** Only the marker layer ticks. The drive, encounter checks and autosave have already resolved. */
export function DriveMotion({
  cells,
  trail,
  westUp,
  onStop,
  children,
}: {
  cells: WastesCell[];
  trail: Hex[];
  westUp: boolean;
  onStop: () => void;
  children: VNode;
}) {
  const path = useRef<SVGPathElement>(null);
  const { d, first, end, last, duration } = useMemo(
    () => course(cells, trail, westUp),
    [cells, trail, westUp],
  );
  const [frame, setFrame] = useState<Frame | null>(null);
  useLayoutEffect(() => {
    const line = path.current as SVGPathElement;
    const length = line.getTotalLength();
    const point = (ms: number, behind = 0) =>
      line.getPointAtLength(Math.max(0, length * distanceAt(ms / duration) - behind));
    const dust: Frame['dust'] = [];
    for (let born = PUFF_INTERVAL; born < duration; born += PUFF_INTERVAL) {
      const { x, y } = point(born, 9);
      dust.push({ x, y, born });
    }
    // Measure from the first animation frame so a busy render never consumes the departure.
    let start: number | undefined;
    let id: number;
    let left = false;
    const tick = (now: number) => {
      start ??= now;
      const elapsed = now - start;
      if (elapsed >= duration + SETTLE) {
        onStop();
        return;
      }
      const at = Math.min(elapsed, duration);
      const { x, y } = point(at);
      const next = point(Math.min(at + 18, duration));
      const dx = westUp ? y - next.y : next.x - x;
      if (Math.abs(dx) > 0.1) left = dx < 0;
      setFrame({
        elapsed,
        x,
        y,
        left: left && elapsed < duration,
        dust: dust.filter((p) => p.born <= elapsed && elapsed - p.born < SETTLE),
      });
      id = requestAnimationFrame(tick);
    };
    setFrame(null);
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [trail, d, westUp, duration, onStop]);

  const { x, y, elapsed, left, dust } = frame ?? { ...first, elapsed: 0, left: false, dust: [] };
  const progress = distanceAt(Math.min(1, elapsed / duration));
  const fade = Math.max(0, (elapsed - duration) / SETTLE);
  const scale =
    1 -
    (1 - first.scale) * Math.max(0, 1 - progress * 6) -
    (1 - end.scale) * Math.max(0, progress * 6 - 5);
  return (
    <g class="drive-motion" data-stop={last.key}>
      <g fill="none" stroke-linecap="round" opacity={1 - fade}>
        <path d={d} stroke="#17212b" stroke-width="3" opacity=".66" />
        <path d={d} stroke="#ffda80" stroke-width="1.5" stroke-dasharray="2 4" />
        <path
          ref={path}
          class="drive-progress"
          d={d}
          stroke="#65ffff"
          stroke-width="1.6"
          pathLength="1"
          stroke-dasharray="1"
          stroke-dashoffset={1 - progress}
        />
      </g>
      {dust.map((p) => {
        const age = (elapsed - p.born) / SETTLE;
        const drift = p.born % (PUFF_INTERVAL * 2) === 0 ? 1 : -1;
        return (
          <g
            key={p.born}
            class="drive-dust"
            opacity={1 - age * age}
            transform={`translate(${p.x} ${p.y}) rotate(${westUp ? -90 : 0}) translate(${drift * age * 4} ${4 - age * (10 + drift * 5)}) scale(${0.66 + age})`}
          >
            <path fill="#94472a" d="M-5 0h2v-2h6v1h2v4H-5z" />
            <path fill="#ffbd71" d="M-6-1h2v-2h5v1h3v3h-10zM5 0h2v2H5z" />
            <path fill="#fff0bf" d="M-4-3h4v2h-4zM-7 2h2v1h-2zM3-5h2v2H3z" />
          </g>
        );
      })}
      {elapsed >= duration && (
        <polygon
          class="drive-stop"
          points={last.points}
          fill="#66ffff"
          fill-opacity=".25"
          stroke="#9bffff"
          stroke-width={3 - 2 * fade}
          opacity={1 - fade}
        />
      )}
      <g
        class="drive-rig"
        transform={`translate(${x} ${y}) rotate(${westUp ? -90 : 0}) scale(${left ? -scale : scale} ${scale})`}
      >
        {children}
      </g>
    </g>
  );
}
