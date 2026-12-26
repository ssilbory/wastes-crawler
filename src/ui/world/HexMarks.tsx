import { Fragment } from 'preact';
import { badgeAside, placeIcons, type HexCell } from '../../render/hex-view.ts';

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
  /** How brightly a town's windows shine, 0 to 1. */
  windows?: number | undefined;
}) {
  const { cell: c, size, part, windows = 0 } = props;
  const icons =
    part === 'labels' ? [] : placeIcons(c).filter((i) => !(props.away && i.kind === 'party'));
  const labels = part !== 'icons';
  const aside = badgeAside(c) * size;
  if (!icons.length && !(labels && (c.site || c.quest || c.rumor))) return null;
  return (
    <g
      class="place-icons"
      transform={`translate(${c.cx} ${c.cy})${props.westUp ? ' rotate(-90)' : ''}`}
      aria-hidden="true"
    >
      {icons.map(({ kind, art, dx, dy, name }) => {
        const s = kind === 'party' || kind === 'town' || kind === 'dungeon' ? 19 : 15;
        const box = { x: dx * size - s / 2, y: dy * size - s / 2, width: s, height: s };
        return (
          <Fragment key={kind}>
            <use
              class={`place-icon ${kind === 'town' ? 'site' : kind}`}
              href={'#hi-' + art}
              {...box}
            >
              <title>{name}</title>
            </use>
            {kind === 'town' && windows > 0 && (
              <use class="town-lights" href="#hi-town-lights" opacity={windows} {...box} />
            )}
          </Fragment>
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
          x={aside + (c.quest ? -10 : -5)}
          y="5.5"
          width="10"
          height="10"
        />
      )}
      {labels && c.quest && (
        <use
          class="quest-badge"
          href="#hi-quest"
          x={aside + (c.rumor ? 0 : -5)}
          y="5.5"
          width="10"
          height="10"
        />
      )}
    </g>
  );
}
