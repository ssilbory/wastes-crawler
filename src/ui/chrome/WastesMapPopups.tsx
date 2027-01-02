import { useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { raidCamp } from '../../game/cwn/crawl/raid-camp.ts';
import { enterSite } from '../../game/cwn/crawl/walk.ts';
import {
  hideoutAt,
  hideoutState,
  waitForDark,
  waitProblem,
} from '../../game/cwn/wastes/hideouts.ts';
import { searchForScrap, searchProblem } from '../../game/cwn/wastes/foot-search.ts';
import { viewOf } from '../../game/cwn/wastes/map.ts';
import { campsInReach } from '../../game/cwn/wastes/drive-in.ts';
import { leaveRide } from '../../game/cwn/wastes/ride-home.ts';
import { needsRig, walking } from '../../game/cwn/wastes/party.ts';
import { scout, scouts } from '../../game/cwn/wastes/scout.ts';
import { siteHere } from '../../game/cwn/wastes/sites.ts';
import { takeExit, type Payment } from '../../game/cwn/wastes/travel.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { roomForFuel, siphonWreck, wreckAt } from '../../game/cwn/wastes/wrecks.ts';
import type { Hex } from '../../rules/hex.ts';
import type { Rng } from '../../rules/rng.ts';
import { PagedCard } from '../PagedCard.tsx';
import { Terrain } from './WastesTerrain.tsx';
import { lines } from '../ListDetail.tsx';
import { FuelBarter } from './FuelBarter.tsx';
import { FuelPurchase } from './FuelPurchase.tsx';
import { FreedPrompt } from './FreedPrompt.tsx';
import { rigReason } from '../../render/split-view.ts';
import { BackInRig } from './RigPopup.tsx';
import { CampPopup } from './CampPopup.tsx';
import { DriveInCard } from './DriveInCard.tsx';
import { CampaignWindowPopup } from './CampaignWindows.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

export type MapPopup = 'here' | 'camp' | 'leads' | 'legend' | 'log' | 'hex' | 'drive';

/** The terrains on this map, with their swatches, and what the map's marks mean. */
function Legend(props: { ctx: WastesContext; world: WastesWorld }) {
  const view = viewOf(props.ctx.content, props.world.map);
  const glyphs = new Set(view.map.terrain.join(''));
  const terrains = props.ctx.content.terrains.filter((t) => glyphs.has(t.glyph));
  return (
    <div class="wastes-legend">
      <ul>
        {terrains.map((t) => (
          <li key={t.glyph}>
            <svg class="legend-hex" viewBox="-19 -17 38 34" aria-hidden="true">
              <Terrain glyph={t.glyph} />
            </svg>
            {t.name}
            {t.passable ? '' : ' (impassable)'}
          </li>
        ))}
      </ul>
      <p class="hint">
        {props.world.away
          ? 'Cyan brackets mark your party on foot, and amber ones the parked rig.'
          : 'Cyan brackets mark your rig.'}{' '}
        Twin towers mark a gate, a water tower marks a settlement and a down arrow marks a crawl
        site. Tents under a red flag mark a raider camp whose lead you bought. Look for a gold drop
        over a wreck to siphon fuel. Highways have yellow center lines. Follow the dashed outlines
        to your destination. A dotted green outline marks a settlement with new work for you. Dark
        hexes are unexplored. Drag to pan, and use − and + (or Ctrl and the wheel) to zoom.
      </p>
    </div>
  );
}

/**
 * What can be done on the crew's hex: a town, a site, a camp beside it to drive into, fuel, a
 * highway off the map, a scout, and leaving the rig or getting back in.
 */
function HereActions(props: {
  ctx: WastesContext;
  world: WastesWorld;
  act: (fn: Parameters<Play>[0]) => void;
  pay: Payment;
  onPay: (p: Payment) => void;
  onTown: (() => void) | null;
  onLeave: () => void;
  onDrive: () => void;
}) {
  const { ctx, world, act } = props;
  const [units, setUnits] = useState('1');
  const [barter, setBarter] = useState('1');
  const parked = needsRig(world) !== null;
  const here = siteHere(ctx, world);
  const exit = viewOf(ctx.content, world.map).exit(world.position);
  const found = hideoutAt(ctx, world, world.position);
  const camp = found && !hideoutState(world, found).taken ? found : null;
  const search = searchProblem(ctx, world);
  return (
    <>
      <div class="actions">
        {props.onTown && here && (
          <button type="button" onClick={props.onTown}>
            Visit {here.name}
          </button>
        )}
        {here?.kind === 'crawl' && (
          <button type="button" onClick={() => act((w) => enterSite(ctx, w))}>
            Go into {here.name}
          </button>
        )}
        {camp && (
          <button type="button" onClick={() => act((w) => raidCamp(ctx, w))}>
            Raid the camp
          </button>
        )}
        {!walking(world) && campsInReach(ctx, world).length > 0 && (
          <button type="button" aria-haspopup="dialog" onClick={props.onDrive}>
            Drive in…
          </button>
        )}
        {camp && !waitProblem(ctx, world) && (
          <button type="button" onClick={() => act((w) => waitForDark(ctx, w))}>
            Wait for dark
          </button>
        )}
        {world.away && (
          <button
            type="button"
            disabled={search !== null}
            title={search ?? undefined}
            onClick={() => act((w, rng) => searchForScrap(ctx, w, rng))}
          >
            Search for scrap · {ctx.content.camp.searchSteps} eighths
          </button>
        )}
        {world.away && wreckAt(ctx, world) && (
          <button
            type="button"
            disabled={!roomForFuel(ctx, world)}
            title={roomForFuel(ctx, world) ? undefined : 'The party can carry no more fuel'}
            onClick={() => act((w, rng) => siphonWreck(ctx, w, rng))}
          >
            Siphon the wreck
          </button>
        )}
        {world.away?.ride && (
          <button type="button" onClick={() => act((w) => leaveRide(ctx, w))}>
            Leave the vehicle
          </button>
        )}
        {exit && (
          <button
            type="button"
            disabled={parked}
            aria-describedby={parked ? 'exit-needs-rig' : undefined}
            onClick={() => act((w, rng) => takeExit(ctx, w, rng))}
          >
            Take {exit.name}
          </button>
        )}
        {scouts(ctx, world).map((s) => (
          <button
            key={`${s.operator}:${s.drone}`}
            type="button"
            onClick={() => act((w, rng) => scout(ctx, w, s.operator, s.drone, rng))}
          >
            Scout with {s.name}
          </button>
        ))}
        {parked ? (
          <BackInRig ctx={ctx} world={world} play={act} />
        ) : (
          <button type="button" aria-haspopup="dialog" onClick={props.onLeave}>
            Leave the rig
          </button>
        )}
      </div>
      {exit && parked && (
        <p id="exit-needs-rig" class="hint">
          {rigReason(world)}
        </p>
      )}
      {here?.services.fuel && (
        <FuelPurchase
          ctx={ctx}
          world={world}
          credits={here.services.credits}
          payment={props.pay}
          onPayment={props.onPay}
          units={units}
          onUnits={setUnits}
          play={act}
        />
      )}
      <FuelBarter ctx={ctx} world={world} units={barter} onUnits={setBarter} play={act} />
    </>
  );
}

interface PopupProps {
  ctx: WastesContext;
  world: WastesWorld;
  open: MapPopup | null;
  play: Play;
  onClose: () => void;
}

/** The map's popups that cover the window: the camp, the leads, and the road log. */
export function WastesMapWindows(
  props: PopupProps & {
    /** Picks a hex to drive to. */
    onCourse: ((to: Hex) => void) | null;
  },
) {
  const { world, open, onClose } = props;
  if (open === 'camp') return <CampPopup {...props} />;
  if (open === 'leads' || open === 'log')
    return (
      <CampaignWindowPopup
        window={open === 'leads' ? 'Leads' : 'Road log'}
        world={world}
        onClose={onClose}
        onCourse={props.onCourse}
      />
    );
  return null;
}

/**
 * The cards over the map, one at a time: what can be done here, the legend, and the rest of what's
 * known of a hex, or a freed captive to answer. An action here closes the card first.
 */
export function WastesMapCards(
  props: PopupProps & {
    pay: Payment;
    onPay: (p: Payment) => void;
    onTown: (() => void) | null;
    onLeave: () => void;
    /** Opens the card for driving into a camp. */
    onDrive: () => void;
    /** The picked hex in words. */
    hex: { title: string; lines: readonly string[] };
  },
) {
  const { ctx, world, open, play, onClose, onTown } = props;
  if (!open) return <FreedPrompt ctx={ctx} world={world} play={play} />;
  if (open === 'legend')
    return (
      <PagedCard label="Legend" onClose={onClose}>
        <Legend ctx={ctx} world={world} />
      </PagedCard>
    );
  if (open === 'hex')
    return (
      <PagedCard label={props.hex.title} onClose={onClose}>
        {lines(props.hex.lines)}
      </PagedCard>
    );
  if (open === 'drive')
    return <DriveInCard ctx={ctx} world={world} play={play} onClose={onClose} />;
  if (open !== 'here') return null;
  return (
    <PagedCard label="Here" onClose={onClose}>
      <HereActions
        ctx={ctx}
        world={world}
        act={(fn) => {
          onClose();
          play(fn);
        }}
        pay={props.pay}
        onPay={props.onPay}
        onTown={
          onTown &&
          (() => {
            onClose();
            onTown();
          })
        }
        onLeave={() => {
          onClose();
          props.onLeave();
        }}
        onDrive={props.onDrive}
      />
    </PagedCard>
  );
}
