import type { Automap as AutomapData } from '../../render/automap-view.ts';
import { AUTOMAP_KEY } from '../../render/automap-marks.ts';
import { automapWindow } from '../../render/automap-window.ts';
import type { Cell } from '../../rules/grid.ts';
import { PHONE, useMedia } from '../media.ts';
import { Automap } from './Automap.tsx';
import { MapKey } from './MapKey.tsx';
import { PopOut } from './PopOut.tsx';

/**
 * The minimap beside the view: the walls and doors round the party and the fixed features found
 * there, a button to expand it.
 */
export function DungeonMinimap(props: {
  map: AutomapData;
  at: Cell;
  dark: boolean;
  open: boolean;
  onOpen: () => void;
}) {
  const { map, at } = props;
  return (
    <button
      type="button"
      class="map-preview"
      aria-label="Expand dungeon map"
      aria-expanded={props.open}
      onClick={props.onOpen}
    >
      {props.dark ? (
        'Map dark'
      ) : (
        <Automap map={map} at={at} label="Minimap" window={automapWindow(map, at)} variant="mini" />
      )}
    </button>
  );
}

/**
 * The dungeon map popped out over the screen, with the key to its marks under it. A square clicked
 * walks the party there; on a phone the map follows the party, so its squares stay big enough to
 * tap (automap-window.ts).
 */
export function DungeonMapPopOut(props: {
  map: AutomapData;
  levelName: string;
  at: Cell;
  dark: boolean;
  onClose: () => void;
  onPick: (cell: Cell) => void;
}) {
  const { map, at } = props;
  const phone = useMedia(PHONE);
  return (
    <PopOut label="Dungeon map" modal onEscape={props.onClose}>
      <section class="panel dungeon-map" aria-label="Automap">
        <button type="button" onClick={props.onClose}>
          Close map
        </button>
        {props.dark ? (
          <p class="automap-dark" role="img" aria-label={`Map of ${props.levelName}`}>
            Too dark to read the map
          </p>
        ) : (
          <>
            <Automap
              map={map}
              at={at}
              label={`Map of ${props.levelName}`}
              onPick={(cell) => {
                props.onClose();
                props.onPick(cell);
              }}
              window={phone ? automapWindow(map, at) : undefined}
            />
            <MapKey kinds={map.key} table={AUTOMAP_KEY} />
          </>
        )}
      </section>
    </PopOut>
  );
}
