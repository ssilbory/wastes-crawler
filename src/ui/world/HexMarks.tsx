import { placeIcons, type HexCell } from '../../render/hex-view.ts';

/**
 * A hex's icons, name and badges, upright even on the west-up phone chart. While the traveler moves,
 * its own icon is left out and the names and badges can be drawn apart, over it.
 */
export function HexMarks(props: {
  cell: HexCell;
  size: number;
  westUp: boolean;
  /** The traveler is drawn elsewhere. */
  away?: boolean;
  part?: 'icons' | 'labels' | undefined;
}) {
  const { cell: c, size, part } = props;
  const icons =
    part === 'labels' ? [] : placeIcons(c).filter((i) => !(props.away && i.kind === 'party'));
  const labels = part !== 'icons';
  if (!icons.length && !(labels && (c.site || c.quest || c.rumor))) return null;
  return (
    <g
      class="place-icons"
      transform={`translate(${c.cx} ${c.cy})${props.westUp ? ' rotate(-90)' : ''}`}
      aria-hidden="true"
    >
      {icons.map(({ kind, art, dx, dy, name }) => {
        const s = kind === 'party' || kind === 'town' || kind === 'dungeon' ? 19 : 15;
        return (
          <use
            key={kind}
            class={`place-icon ${kind === 'town' ? 'site' : kind}`}
            href={'#hi-' + art}
            x={dx * size - s / 2}
            y={dy * size - s / 2}
            width={s}
            height={s}
          >
            <title>{name}</title>
          </use>
        );
      })}
      {labels && c.site && (
        <text class="site-name" x="0" y={c.cy < size ? -8 : -11.5}>
          {c.site}
        </text>
      )}
      {labels && c.rumor && (
        <use
          class="rumor-badge"
          href="#hi-rumor"
          x={c.quest ? -10 : -5}
          y="5.5"
          width="10"
          height="10"
        />
      )}
      {labels && c.quest && (
        <use
          class="quest-badge"
          href="#hi-quest"
          x={c.rumor ? 0 : -5}
          y="5.5"
          width="10"
          height="10"
        />
      )}
    </g>
  );
}
