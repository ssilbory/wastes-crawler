import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { MAX_NIGHTS, travelTo } from '../../game/cwn/wastes/journey.ts';
import { driveTo, fuelShortfall, scavengeFuel } from '../../game/cwn/wastes/travel.ts';
import { onFoot, rigHex } from '../../game/cwn/wastes/party.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { roomForFuel, siphonWreck, wreckAt } from '../../game/cwn/wastes/wrecks.ts';
import { searchForScrap, searchProblem } from '../../game/cwn/wastes/foot-search.ts';
import { driveHome, leaveRide } from '../../game/cwn/wastes/ride-home.ts';
import { driveLine } from '../../render/raid-view.ts';
import { lowFuelWarning } from '../../render/wastes-info.ts';
import { hexKey, type Hex } from '../../rules/hex.ts';
import type { Rng } from '../../rules/rng.ts';
import { BackInRig } from './RigPopup.tsx';
import type { MapPopup } from './WastesMapPopups.tsx';
import { KeyHelp } from '../world/KeyHelp.tsx';
import { CHROME_MAP_KEYS } from '../../render/key-help.ts';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/**
 * The row under the wastes map: travel to the picked hex, go today only, make camp and what can
 * be done here (popups), and the leads, the legend, and the road log.
 */
export function WastesMapActions(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  onDrive: (trail: Hex[]) => void;
  /** The picked hex, when it is somewhere else and the rig can reach it. */
  to: Hex | null;
  alternative: { label: string; select: () => void } | null;
  busy: boolean;
  onOpen: (popup: MapPopup) => void;
}) {
  const { ctx, world, play, to, busy } = props;
  const drive = (target: Hex, todayOnly: boolean) =>
    play((w, rng) => {
      const trail = [w.position];
      const why = todayOnly
        ? driveTo(ctx, w, target, rng, trail)
        : travelTo(ctx, w, target, rng, MAX_NIGHTS, trail);
      if (trail.length > 1 && !w.over && !w.encounter) props.onDrive(trail);
      return why;
    });
  const warning = world.over ? null : lowFuelWarning(ctx, world);
  const home = driveLine(ctx, world);
  const search = searchProblem(ctx, world);
  return (
    <div class="exploration-actions wastes-actions">
      {warning && (
        <p class="hud-warn wastes-fuel-warning" role="status">
          {warning}
        </p>
      )}
      {!busy && world.away && hexKey(rigHex(world)) === hexKey(world.position) && (
        <BackInRig ctx={ctx} world={world} play={play} main />
      )}
      {!busy && to && (
        <button type="button" onClick={() => drive(to, false)}>
          Travel there
        </button>
      )}
      {!busy && to && (
        <button type="button" onClick={() => drive(to, true)}>
          {onFoot(world) ? 'Walk' : 'Drive'} today only
        </button>
      )}
      {props.alternative && (
        <button class="create" type="button" onClick={props.alternative.select}>
          Select reachable hex {props.alternative.label}
        </button>
      )}
      {!busy && (
        <button type="button" aria-haspopup="dialog" onClick={() => props.onOpen('camp')}>
          Make camp
        </button>
      )}
      {!busy && fuelShortfall(ctx, world) > 0 && (
        <button type="button" onClick={() => play((w, rng) => scavengeFuel(ctx, w, rng))}>
          Scavenge fuel · 1 day
        </button>
      )}
      {!busy && home && (
        <button
          class="create"
          type="button"
          onClick={() => play((w, rng) => driveHome(ctx, w, rng))}
        >
          Drive to the rig · {home}
        </button>
      )}
      {!busy && world.away?.ride && (
        <button type="button" onClick={() => play((w) => leaveRide(ctx, w))}>
          Leave the vehicle
        </button>
      )}
      {!busy && world.away && (
        <button
          type="button"
          disabled={search !== null}
          title={search ?? undefined}
          onClick={() => play((w, rng) => searchForScrap(ctx, w, rng))}
        >
          Search for scrap · {ctx.content.camp.searchSteps} eighths
        </button>
      )}
      {!busy && wreckAt(ctx, world) && (
        <button
          type="button"
          disabled={!roomForFuel(ctx, world)}
          title={roomForFuel(ctx, world) ? undefined : 'No room for more fuel'}
          onClick={() => play((w, rng) => siphonWreck(ctx, w, rng))}
        >
          Siphon the wreck
        </button>
      )}
      {!busy && (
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
      <KeyHelp rows={CHROME_MAP_KEYS} />
    </div>
  );
}
