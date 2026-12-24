import { useMemo } from 'preact/hooks';
import { partyArt, type PlaceArt, type TravelForm } from '../../render/hex-view.ts';
import { ICONS, heightOf, widthOf } from '../../render/pixel/bitmaps.ts';
import { blit } from '../../render/pixel/blit.ts';
import { newFrame } from '../../render/pixel/frame.ts';
import { overlandLight } from '../../render/pixel/overland-marks.ts';
import { Popup } from '../Popup.tsx';
import { useSettings } from '../settings-store.ts';
import { Road } from './HexLand.tsx';
import { toURL } from './PixelLand.tsx';

type Mark = PlaceArt | 'quest' | 'rumor' | 'road' | 'destination' | 'route';
const entries: [Mark, string][] = [
  ['party', 'Party'],
  ['town', 'Town'],
  ['dungeon', 'Dungeon'],
  ['rumor', 'Tavern rumor'],
  ['quest', 'Quest'],
  ['road', 'Road'],
  ['route', 'Route'],
  ['destination', 'Destination'],
  ['exit', 'Way out'],
  ['grove', 'Grove'],
  ['lair', 'Lair'],
  ['camp', 'Siege camp'],
];

/** A single sprite from the map's icon layer, here in daylight. */
function Sprite({ kind }: { kind: PlaceArt }) {
  const bitmap = ICONS[kind];
  const w = widthOf(bitmap) + 2,
    h = heightOf(bitmap) + 2;
  const href = useMemo(() => {
    const frame = newFrame(w, h);
    blit(frame, bitmap, w / 2, h / 2, 0);
    return toURL(frame, overlandLight());
  }, [bitmap]);
  return <image href={href} x={-w} y={-h} width={w * 2} height={h * 2} />;
}

function Sample({ kind, pixel }: { kind: Mark; pixel: boolean }) {
  if (kind === 'road') return <Road d="M-10 5Q-5 -5 0 -1T10 -5" />;
  if (kind === 'destination' || kind === 'route')
    return (
      <g class={'hex ' + kind}>
        <polygon class="hit" points="-11,0 -5.5,-9.5 5.5,-9.5 11,0 5.5,9.5 -5.5,9.5" />
      </g>
    );
  if (pixel && kind !== 'quest' && kind !== 'rumor') return <Sprite kind={kind} />;
  return <use href={'#hi-' + kind} x="-10" y="-10" width="20" height="20" />;
}

export function OverlandKey(props: {
  close: () => void;
  westUp: boolean;
  /** How the party travels now, as its marker on the map shows. */
  form: TravelForm;
}) {
  const { close, westUp, form } = props;
  // On west-up maps PixelLand leaves upright marks to the vector layer.
  const pixel = useSettings().graphics === 'pixel';
  return (
    <Popup size="screen" title="Map key" label="Map key" class="overland-key" onClose={close}>
      <ul>
        {entries.map(([kind, label]) => (
          <li key={kind}>
            <svg
              class={pixel ? 'key-icon pixel' : 'key-icon'}
              viewBox="-13 -13 26 26"
              aria-hidden="true"
            >
              <Sample kind={kind === 'party' ? partyArt(form) : kind} pixel={pixel && !westUp} />
            </svg>
            {label}
          </li>
        ))}
      </ul>
    </Popup>
  );
}
