import type { Float } from '../../../render/fight-fx.ts';
import type { Beat } from '../../../render/foot/beats.ts';
import { along, numberAt, type Point } from '../../../render/foot/foot-lines.ts';

/** The numbers from the last step over someone's figure (fight-fx.css). */
export function Numbers(props: { floats: readonly Float[] | undefined }) {
  if (!props.floats) return null;
  return (
    <span class="foot-numbers" aria-hidden="true">
      {props.floats.map((f, i) => (
        <span key={i} class={`float ${f.kind}`} style={{ animationDelay: `${f.delay}s` }}>
          {f.text}
        </span>
      ))}
    </span>
  );
}

/** One attack as it happens: a tracer and muzzle flash or a blow's arc, and the number it does. */
export function Blow(props: {
  beat: Beat;
  from: Point;
  to: Point;
  box: { w: number; h: number };
  /** Over in a moment, its number shown with the step's others. */
  fades: boolean;
  /** One of several at once, whose numbers are smaller. */
  many: boolean;
}) {
  const { beat, from, to, box } = props;
  const lands = beat.kind !== 'miss';
  // A miss goes past.
  const end = lands ? to : { x: to.x + (to.x - from.x) * 0.12, y: to.y - 34 };
  const small = props.many || beat.float === 'pinned';
  const size = (box.w < 700 ? 34 : 60) * (small ? 0.6 : 1);
  const number = numberAt(to, box.w, size);
  return (
    <>
      <svg
        class={props.fades ? 'foot-lines foot-lines-fade' : 'foot-lines'}
        width={box.w}
        height={box.h}
        aria-hidden="true"
      >
        {beat.how === 'shot' && (
          <g shape-rendering="crispEdges">
            <path
              class="foot-tracer-far"
              d={`M${along(from, end, 0.05)}L${along(from, end, 0.97)}`}
            />
            <path class="foot-tracer" d={`M${along(from, end, 0.42)}L${along(from, end, 0.95)}`} />
            <path
              class="foot-tracer-hot"
              d={`M${along(from, end, 0.62)}L${along(from, end, 0.95)}`}
            />
            <g transform={`translate(${from.x} ${from.y}) scale(${from.x < to.x ? -1 : 1} 1)`}>
              <path fill="#ff8a34" d="M6-6H-8V-14H-14V-6H-30V6H-14V14H-8V6H6z" />
              <path fill="#ffe9a0" d="M4-4H-8V-8H-12V-3H-22V3H-12V8H-8V4H4z" />
              <path fill="#fff" d="M2-2H-12V2H2z" />
            </g>
          </g>
        )}
        {beat.how === 'blow' && (
          <g
            shape-rendering="crispEdges"
            transform={`translate(${to.x} ${to.y}) scale(${from.x < to.x ? 1 : -1} 1)`}
          >
            <path class="foot-swing" d="M-26-30Q10-26 16 2Q18 20 4 30Q10 6-26-30Z" />
          </g>
        )}
        {lands && (
          <g transform={`translate(${to.x} ${to.y})`} shape-rendering="crispEdges">
            <path fill="#ffe9a0" d="M-3-14h6v8h8v6h-8v8h-6v-8h-8v-6h8z" />
            <path fill="#ec6a5c" d="M14-18h5v5h-5zM18 6h4v4h-4zM-22-12h4v4h-4zM-18 10h5v5h-5z" />
          </g>
        )}
      </svg>
      {!props.fades && (
        <span
          class={`foot-damage foot-damage-${beat.kind}`}
          style={{ left: number.x, top: number.y, fontSize: size }}
          aria-hidden="true"
        >
          {beat.float}
        </span>
      )}
    </>
  );
}
