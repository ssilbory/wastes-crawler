import { useCallback, useState } from 'preact/hooks';
import type { World } from '../../game/world/types.ts';
import { headForTown, setDestination, suggestPlan } from '../../game/world/plans.ts';
import { regionMap } from '../../game/world/region.ts';
import { hexKey } from '../../rules/hex.ts';
import { data } from '../builder/data.ts';
import { HexMap } from './HexMap.tsx';
import { OverlandKey } from './OverlandKey.tsx';
import { ZoomFrame } from './ZoomFrame.tsx';
import { dayTint } from '../../render/hex-art.ts';
import { overlandSky } from '../../render/overland-sky.ts';
import { PartyFooter } from './PartyFooter.tsx';
import { EncounterPanel } from './EncounterPanel.tsx';
import { RevivePopOut, useReviveAsk } from './HealerPanel.tsx';
import { ScreenWindows } from './ScreenWindows.tsx';
import { DeadPopOut, useDeadAsk } from './DeadAsk.tsx';
import { SurrenderPopOut, surrenderOpen } from './SurrenderPanel.tsx';
import { ChoicePopOuts, ladenOpen } from './LadenPopOut.tsx';
import { useKeys } from '../keys.ts';
import { useSettings } from '../settings-store.ts';
import { KeyHelp } from './KeyHelp.tsx';
import { MAP_KEYS } from '../../render/key-help.ts';
import type { PartyScreen } from './PartyButtons.tsx';
import { JourneyLog, JournalButton } from './JournalPanel.tsx';
import { MapActions } from './MapActions.tsx';
import { MapPlan } from './MapPlan.tsx';
import { wayDownHere } from '../../game/dungeon/ruins.ts';
import type { QuarterPlan } from '../../game/world/types.ts';
import { useMedia, PHONE_LANDSCAPE } from '../media.ts';
import { useMapView } from './map-view.ts';
import { MapReadouts } from './MapReadouts.tsx';
import { travelForm, type Trip } from './trip.ts';
import { useTrip } from './use-trip.ts';

const stampOf = (w: World) => `${w.day}/${w.quarter}/${hexKey(w.position)}`;

export function MapScreen(props: {
  world: World;
  version: number;
  onChange: () => void;
  /** These three return the trip they made, for the map to play back (trip.ts). */
  onPass: (plan: QuarterPlan) => Trip | null;
  /** Travels on toward the destination (travel-on.ts); also tells why it stopped. */
  onTravel: () => { trip: Trip | null; stop: string };
  onFight: () => void;
  onLeave: () => void;
  onTown: () => void;
  onOpen: (screen: PartyScreen, memberId?: string) => void;
  onRide: () => Trip | null;
  onEnter: () => void;
  onCross: () => void;
  onExport: () => void;
  onAbandon: () => void;
  /** Back to the Overland's start screen. */
  onStart: () => void;
}) {
  const w = props.world;
  const westUp = useMedia(PHONE_LANDSCAPE);
  const { wideOverlandMaps, finerMapZoom } = useSettings();
  const [showKey, setShowKey] = useState(false);
  const [showPlan, setShowPlan] = useState(false);
  const closePlan = useCallback(() => setShowPlan(false), []);
  const [logOpen, setLogOpen] = useState(false);
  // Asks about reviving the fallen before the party moves on (Sam's call).
  const revive = useReviveAsk(w);
  // Then about the dead, where someone can question or raise them (Sam's call).
  const dead = useDeadAsk(w);
  const deadOpen = dead.offer !== null && !revive.open && !surrenderOpen(w);
  const blocked = revive.open || surrenderOpen(w) || deadOpen;
  const map = regionMap(data, w.region);
  const [plan, setPlan] = useState<{ version: number; plan: QuarterPlan } | null>(null);
  const current = plan?.version === props.version ? plan.plan : suggestPlan(w, data);
  const choose = (p: QuarterPlan) => setPlan({ version: props.version, plan: p });
  // Why Travel on stopped, shown until the party is somewhere else or time moves on.
  const [travelled, setTravelled] = useState<{ at: string; text: string } | null>(null);
  const stamp = stampOf(w);
  const { trip, play, end, arrive, arrivals } = useTrip(westUp);
  const travel = () => {
    const { trip: made, stop } = props.onTravel();
    play(made);
    setTravelled({ text: stop, at: stampOf(w) });
  };
  const ride = () => play(props.onRide());
  const nearestTown = () => {
    const name = headForTown(w, data);
    setTravelled({
      text: name ? `Heading for ${name}.` : 'No known town is in reach.',
      at: stampOf(w),
    });
    props.onChange();
  };
  const hike = () => choose(suggestPlan(w, data, 'hike'));
  const camp = () => choose(suggestPlan(w, data, 'camp'));
  const view = useMapView(w, map, props.version, westUp, wideOverlandMaps);
  const { cells, destination, routeLength, partyFocus, partyStop, display, width, height } = view;
  const town = map.siteAt(w.position);
  const here = town?.name ?? map.terrainAt(w.position).name;
  const way = wayDownHere(w, data);
  const road = map.exitAt(w.position);
  // G travels on, H and C pick the plan, Q plays the quarter out, T visits the town. Space plays the quarter out
  // toward a targeted hex, hiking or camping as planned (Sam's call); with no hex targeted, it
  // visits the town or goes down the way here. Only while the quarter's plan is on show, so never
  // over an encounter or on a coach.
  const planning = !w.encounter && !w.coach;
  const pass = () => play(props.onPass(current));
  const canPlan = !w.encounter && !blocked && !ladenOpen(w);
  const target = destination
    ? (destination.dungeon ?? destination.lair ?? destination.label)
    : 'None';
  const targeted = w.destination !== null;
  useKeys({
    g: planning && targeted ? travel : undefined,
    h: planning && targeted ? hike : undefined,
    c: planning ? camp : undefined,
    q: planning ? pass : undefined,
    t: planning && town ? props.onTown : undefined,
    ' ': !planning
      ? undefined
      : targeted
        ? pass
        : town
          ? props.onTown
          : way
            ? props.onEnter
            : undefined,
  });
  const tools = (
    <>
      <JournalButton onOpen={() => setLogOpen(true)} />
      <KeyHelp rows={MAP_KEYS} />
    </>
  );
  return (
    <div class="world map-screen exploration overland">
      {showKey && (
        <OverlandKey westUp={westUp} form={travelForm(w, data)} close={() => setShowKey(false)} />
      )}
      <MapReadouts
        world={w}
        here={here}
        region={map.name}
        target={target}
        routeLength={routeLength}
      />
      <div class="world-main">
        <div class="world-left">
          <ZoomFrame
            key={String(westUp)}
            class="map-wrap"
            pan
            focus={partyFocus}
            start={view.known}
            reveal={partyStop && { ...partyStop, turn: arrivals, held: trip !== null }}
            size={display}
            finerZoom={finerMapZoom}
            overlay={
              travelled?.at === stamp && (
                <p class="exploration-feedback" role="status">
                  {travelled.text}
                </p>
              )
            }
            controls={
              <button type="button" aria-haspopup="dialog" onClick={() => setShowKey(true)}>
                Key
              </button>
            }
          >
            <HexMap
              cells={cells}
              width={width}
              height={height}
              display={display}
              tint={dayTint(w.quarter)}
              sky={overlandSky(w.quarter, map.weather)}
              travel={trip && { trip, onEnd: arrive }}
              onPick={(col, row) => {
                end();
                if (!w.encounter && !w.coach && setDestination(w, data, { col, row }))
                  props.onChange();
              }}
            />
          </ZoomFrame>
          <div class="exploration-actions" inert={canPlan && showPlan}>
            <MapActions
              world={w}
              canPlan={canPlan}
              hiking={current.kind === 'hike'}
              town={town?.name}
              way={way}
              road={road?.name}
              onPlan={() => setShowPlan(true)}
              onRide={ride}
              onPass={pass}
              onTravel={travel}
              onTown={props.onTown}
              onEnter={props.onEnter}
              onCross={props.onCross}
            />
            {!w.encounter && tools}
          </div>
          {w.encounter && (
            <EncounterPanel
              tools={tools}
              world={w}
              onFight={props.onFight}
              onLeave={props.onLeave}
              onChange={props.onChange}
            />
          )}
          {revive.open && (
            <RevivePopOut world={w} onChange={props.onChange} onLeave={revive.dismiss} />
          )}
          {!revive.open && surrenderOpen(w) && (
            <SurrenderPopOut world={w} onChange={props.onChange} />
          )}
          {deadOpen && <DeadPopOut world={w} ask={dead} onChange={props.onChange} />}
          <ChoicePopOuts world={w} blocked={blocked} onChange={props.onChange} />
          {/* Everything but the quarter's plan is a window from the ☰ menu (Sam's call). */}
          <ScreenWindows
            world={w}
            screen="map"
            inTown={town !== undefined}
            reviving={revive.open}
            onChange={props.onChange}
            onExport={props.onExport}
            onAbandon={props.onAbandon}
            onStart={props.onStart}
            onOpen={props.onOpen}
          />
          {canPlan && showPlan && (
            <MapPlan
              world={w}
              plan={current}
              destination={destination}
              routeLength={routeLength}
              travelled={travelled?.at === stamp ? travelled.text : null}
              onPlan={choose}
              onHike={hike}
              onCamp={camp}
              onPass={pass}
              onTravel={travel}
              onRide={ride}
              onNearestTown={nearestTown}
              onClose={closePlan}
            />
          )}
        </div>
      </div>
      {logOpen && <JourneyLog world={w} onClose={() => setLogOpen(false)} />}
      <PartyFooter members={w.members} onMember={(id) => props.onOpen('character', id)} />
    </div>
  );
}
