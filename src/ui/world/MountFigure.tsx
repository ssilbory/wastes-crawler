import type { HpLevel } from '../../render/hp-level.ts';
import type { MountFigure as Kind } from '../../data/schemas/index.ts';
import { mountLayers, SADDLE, type Layer } from '../../render/mount-art.ts';

function Picture(props: { class: string; box: string; layers: Layer[] }) {
  return (
    <svg class={props.class} viewBox={props.box} aria-hidden="true" shape-rendering="crispEdges">
      {props.layers.map((l, i) => (
        <path key={i} fill={l.fill} d={l.d} transform={l.at} />
      ))}
    </svg>
  );
}

/** An animal, hurt or whole, at the scale all of them share. Its name and hit points go beside it. */
export function MountFigure({ kind, health }: { kind: Kind; health: HpLevel }) {
  const layers = [
    { fill: '#0c0909', d: 'M4 35h48v2H4z M8 34h40v4H8z' },
    ...mountLayers(kind, health),
  ];
  return <Picture class="mount-figure" box="0 0 56 40" layers={layers} />;
}

/** The saddle they all wear, with no one in it. */
export const EmptySaddle = () => <Picture class="empty-saddle" box="18 9 20 20" layers={SADDLE} />;
