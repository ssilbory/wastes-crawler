import { useLayoutEffect, useMemo, useState } from 'preact/hooks';
import type { DayTint } from '../../render/hex-art.ts';
import { partyArt, type HexCell } from '../../render/hex-view.ts';
import { UNIT } from '../../render/pixel/hexgrid.ts';
import { TRAIL_FADE, trailDots, travelerAt, voyage } from '../../render/travel-motion.ts';
import { PartySprite } from './PartySprite.tsx';
import type { Trip } from './trip.ts';
import './travel-motion.css';

export interface TravelProps {
  cells: HexCell[];
  trip: Trip;
  size: number;
  westUp: boolean;
  /** Drawn as pixel art, on the map's pixels. */
  pixel: boolean;
}

/**
 * Milliseconds into the trip, from the first animation frame so a slow render never eats the
 * start. Everything showing the same trip begins on the same frame, so it stays in step.
 */
function useElapsed(trip: Trip, total: number, onEnd?: () => void): number {
  const [now, setNow] = useState({ trip, ms: 0 });
  useLayoutEffect(() => {
    let start: number | undefined;
    let id = requestAnimationFrame(function tick(time) {
      start ??= time;
      const ms = time - start;
      if (ms >= total) onEnd?.();
      setNow({ trip, ms: Math.min(ms, total) });
      if (ms < total) id = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(id);
  }, [trip, total, onEnd]);
  return now.trip === trip ? now.ms : 0;
}

const useVoyage = ({ cells, trip, size, westUp }: TravelProps) =>
  useMemo(() => voyage(cells, trip.path, size, westUp), [cells, trip, size, westUp]);

const GAP = 4 * UNIT;
/** How high a step lifts the marker, in map units. */
const LIFT = UNIT;

/** A square of `side` pixels about a point, on the map's pixels. */
const square = (x: number, y: number, side: number) => {
  const corner = (v: number) => (Math.floor(v / UNIT) - (side - 1) / 2) * UNIT;
  const s = side * UNIT;
  return `M${corner(x)} ${corner(y)}h${s}v${s}h${-s}z`;
};

/** The dotted trail behind the traveler, fading once it stops. */
export function TravelTrail(props: TravelProps) {
  const v = useVoyage(props);
  const ms = useElapsed(props.trip, v.move + TRAIL_FADE);
  const dots = useMemo(() => trailDots(v.way, GAP), [v]);
  const gone = travelerAt(v, ms).at;
  const passed = dots.filter((d) => d.at <= gone);
  const draw = (side: number) =>
    passed
      .map((d) => (props.pixel ? square(d.x, d.y, side) : `M${d.x.toFixed(1)} ${d.y.toFixed(1)}h0`))
      .join('');
  return (
    <g
      class={props.pixel ? 'travel-trail pixel' : 'travel-trail'}
      aria-hidden="true"
      opacity={1 - Math.max(0, ms - v.move) / TRAIL_FADE}
    >
      <path class="casing" d={draw(3)} />
      <path class="track" d={draw(1)} />
    </g>
  );
}

/** The one party marker while a trip plays, ending exactly as the settled marker stands. */
export function Traveler(props: TravelProps & { tint?: DayTint | undefined; onEnd: () => void }) {
  const { trip, westUp, pixel, tint } = props;
  const v = useVoyage(props);
  const ms = useElapsed(trip, v.move + TRAIL_FADE, props.onEnd);
  const p = travelerAt(v, ms);
  const form = ms < v.move ? trip.form : trip.arrival;
  const art = partyArt(form);
  const home = v.way.at(-1);
  const s = 19;
  return (
    <g
      class="traveler party"
      data-form={form}
      data-stop={v.stops.at(-1)?.key}
      aria-hidden="true"
      transform={pixel ? undefined : `translate(${p.x} ${p.y})${westUp ? ' rotate(-90)' : ''}`}
    >
      {pixel && home ? (
        <PartySprite art={art} at={p} home={home} left={p.left} lift={p.lift} tint={tint} />
      ) : (
        <use
          href={'#hi-' + art}
          x={-s / 2}
          y={-s / 2}
          width={s}
          height={s}
          transform={`translate(0 ${-p.lift * LIFT}) scale(${p.left ? -1 : 1} 1)`}
        />
      )}
    </g>
  );
}

/** Marks the hex a party reached with no known path to play back. */
export function ArrivalPulse(props: TravelProps & { onEnd: () => void }) {
  const { cells, trip } = props;
  const ms = useElapsed(trip, TRAIL_FADE, props.onEnd);
  const [at] = trip.path;
  const cell = cells.find((c) => c.col === at?.col && c.row === at.row);
  const t = ms / TRAIL_FADE;
  return (
    <polygon
      class="arrival-pulse"
      data-stop={cell?.key}
      aria-hidden="true"
      points={cell?.points}
      opacity={1 - t}
      stroke-width={5 - 3 * t}
    />
  );
}
