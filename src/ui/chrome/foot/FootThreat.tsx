import { along, type Point } from '../../../render/foot/foot-lines.ts';

/** Whom a foe means its next turn for: a dashed line from one to the other, and a mark on them. */
export function FootThreat(props: { from: Point; to: Point; box: { w: number; h: number } }) {
  const { from, to, box } = props;
  const size = box.w < 700 ? 11 : 16;
  const arm = (x: number, y: number) =>
    `M${x * size} ${y * size}L${x * size * 0.45} ${y * size * 0.45}`;
  const arms = arm(-1, 0) + arm(1, 0) + arm(0, -1) + arm(0, 1);
  return (
    <svg class="foot-threat" width={box.w} height={box.h} aria-hidden="true">
      <path class="foot-threat-line" d={`M${along(from, to, 0.06)}L${along(from, to, 0.94)}`} />
      <g transform={`translate(${to.x} ${to.y})`}>
        {['foot-threat-edge', 'foot-threat-mark'].map((c) => (
          <g key={c} class={c}>
            <circle r={size * 0.72} />
            <path d={arms} />
          </g>
        ))}
      </g>
    </svg>
  );
}
