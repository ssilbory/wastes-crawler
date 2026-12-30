import { GROUP_ART, LOCATED_ART } from '../../render/automap-view.ts';
import type { Discovery } from '../../render/automap-places.ts';
import { furnitureParts } from '../../render/furniture-art.ts';

const paths = {
  out: 'M5 1H1v10h4V9H3V3h2ZM8 2l4 4-4 4V7H4V5h4Z',
  up: 'M6 0l5 5H8v3H4V5H1ZM1 9h10v2H1Z',
  down: 'M1 1h10v2H1ZM4 4h4v3h3l-5 5-5-5h3Z',
  trap: 'M6 0l6 11H0ZM5 4h2v3H5ZM5 8h2v2H5Z',
  chest: 'M1 2h10v8H1ZM3 4v1h6V4ZM3 6v2h6V6H7v1H5V6Z',
  sensed: 'M6 0l2 4 4 2-4 2-2 4-2-4-4-2 4-2ZM6 4L4 6l2 2 2-2Z',
  lock: 'M2 5h1V3a3 3 0 0 1 6 0v2h1v6H2ZM5 5h2V3a1 1 0 0 0-2 0ZM5 7h2v2H5Z',
  group: GROUP_ART,
  boss: LOCATED_ART.boss.d,
  vault: LOCATED_ART.vault.d,
  hoard: LOCATED_ART.hoard.d,
};

/** Identical silhouettes at cell size and beside the discovery names. */
export function MapSymbol({ entry }: { entry: Discovery }) {
  const { kind } = entry;
  const located = kind === 'boss' || kind === 'hoard' || kind === 'vault';
  if (
    kind === 'rubble' ||
    kind === 'altar' ||
    kind === 'bones' ||
    kind === 'fountain' ||
    kind === 'brazier'
  ) {
    return (
      <svg class={`map-symbol furniture ${kind}`} viewBox="0 0 48 48" aria-hidden="true">
        <title>{entry.title}</title>
        {furnitureParts(kind).map((p, i) => (
          <path
            key={i}
            class={p.kind}
            d={p.d}
            stroke-width={p.kind === 'fill' ? undefined : p.width}
          />
        ))}
      </svg>
    );
  }
  return (
    <svg
      class={`map-symbol mark ${located ? 'located ' : ''}${kind}`}
      viewBox="0 0 12 12"
      aria-hidden="true"
    >
      <title>{entry.title}</title>
      <path d={paths[kind]} fill-rule="evenodd" />
    </svg>
  );
}
