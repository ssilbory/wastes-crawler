import type { MapLegend as Legend } from '../../render/map-legend.ts';

/** The scale bar and compass in the strip under a full level map (map-legend.ts). */
export function MapLegend(props: { legend: Legend }) {
  const { legend } = props;
  const end = legend.blocks.at(-1) as Legend['blocks'][number];
  return (
    <g class="map-legend">
      {legend.blocks.map((b) => (
        <rect
          key={b.x}
          class={b.dark ? 'dark' : 'light'}
          x={b.x}
          y={legend.y}
          width={b.width}
          height={4}
        />
      ))}
      <text x={0} y={legend.y - 2}>
        0
      </text>
      <text x={end.x + end.width} y={legend.y - 2} text-anchor="end">
        {legend.label}
      </text>
      <g class="compass" transform={`translate(${legend.compass.x} ${legend.compass.y})`}>
        <title>North is up</title>
        <path class="needle" d="M0,-8L2.6,0H-2.6Z" />
        <path class="tail" d="M0,8L2.6,0H-2.6Z" />
        <text x={-8} y={3} text-anchor="end">
          N
        </text>
      </g>
    </g>
  );
}
