import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { travelTo } from '../../game/cwn/wastes/journey.ts';
import { camp, driveTo, type fuelExit, scavengeFuel } from '../../game/cwn/wastes/travel.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { hexKey, type Hex } from '../../rules/hex.ts';
import type { Rng } from '../../rules/rng.ts';
import type { MapPopup } from './WastesMapPopups.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/**
 * The row under the wastes map: travel to the picked hex, drive today only, make camp, what can be
 * done here (a popup), and the leads, the legend, and the road log.
 */
export function WastesMapActions(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  /** The picked hex, when it is somewhere else and the rig can reach it. */
  to: Hex | null;
  exit: ReturnType<typeof fuelExit>;
  onPick: (hex: Hex) => void;
  busy: boolean;
  somethingHere: boolean;
  onOpen: (popup: MapPopup) => void;
}) {
  const { ctx, world, play, to, busy, exit } = props;
  return (
    <div class="exploration-actions wastes-actions">
      {exit && exit.shortfall > 0 ? (
        <button
          class="create"
          type="button"
          onClick={() => play((w, rng) => scavengeFuel(ctx, w, rng))}
        >
          Scavenge fuel · 1 day
        </button>
      ) : exit?.routeBlocked ? (
        <button class="create" type="button" onClick={() => props.onPick(exit.cheapest)}>
          Select reachable hex {hexKey(exit.cheapest)}
        </button>
      ) : (
        !busy &&
        to && (
          <>
            <button type="button" onClick={() => play((w, rng) => travelTo(ctx, w, to, rng))}>
              Travel there
            </button>
            <button type="button" onClick={() => play((w, rng) => driveTo(ctx, w, to, rng))}>
              Drive today only
            </button>
          </>
        )
      )}
      {!busy && (
        <button type="button" onClick={() => play((w, rng) => camp(ctx, w, rng))}>
          Make camp
        </button>
      )}
      {!busy && props.somethingHere && (
        <button type="button" aria-haspopup="dialog" onClick={() => props.onOpen('here')}>
          Here
        </button>
      )}
      {!world.over && (
        <button type="button" aria-haspopup="dialog" onClick={() => props.onOpen('leads')}>
          Leads
        </button>
      )}
      <button type="button" aria-haspopup="dialog" onClick={() => props.onOpen('legend')}>
        Legend
      </button>
      <button type="button" aria-haspopup="dialog" onClick={() => props.onOpen('log')}>
        Road log
      </button>
    </div>
  );
}
