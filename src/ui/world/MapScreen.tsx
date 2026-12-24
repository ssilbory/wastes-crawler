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
import { PartyPanel } from './PartyPanel.tsx';
import { EncounterPanel } from './EncounterPanel.tsx';
import { RevivePopOut, useReviveAsk } from './HealerPanel.tsx';
import { ScreenWindows } from './ScreenWindows.tsx';
import { DeadPopOut, useDeadAsk } from './DeadAsk.tsx';
import { SurrenderPopOut, surrenderOpen } from './SurrenderPanel.tsx';
import { ChoicePopOuts, ladenOpen } from './LadenPopOut.tsx';
import { PopOut } from './PopOut.tsx';
import { useKeys } from '../keys.ts';
import { useSettings } from '../settings-store.ts';
import { KeyHelp } from './KeyHelp.tsx';
import { MAP_KEYS } from '../../render/key-help.ts';
import { openQuests } from './QuestLog.tsx';
import type { PartyScreen } from './PartyButtons.tsx';
import { JournalPanel } from './JournalPanel.tsx';
import { CoachPanel } from './CoachPanel.tsx';
import { QuarterPanel } from './QuarterPanel.tsx';
import { typeOf } from '../../game/world/npcs.ts';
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
  const able = w.members.filter((m) => !m.dead && m.character.hp.current > 0);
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
      <JournalPanel world={w} compact />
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
            {canPlan && (
              <button type="button" onClick={() => setShowPlan(true)}>
                {w.coach ? 'Coach' : 'Plan'}
              </button>
            )}
            {canPlan && w.coach && (
              <button type="button" onClick={ride}>
                Ride on
              </button>
            )}
            {canPlan && !w.coach && (
              <button type="button" aria-keyshortcuts={targeted ? 'Q Space' : 'Q'} onClick={pass}>
                {current.kind === 'hike' ? 'Hike' : 'Camp'} for the quarter
              </button>
            )}
            {canPlan && !w.coach && targeted && (
              <button type="button" aria-keyshortcuts="G" onClick={travel}>
                Travel on
              </button>
            )}
            {town && !w.encounter && !w.coach && (
              <button
                type="button"
                class="bar-go"
                aria-keyshortcuts={targeted ? 'T' : 'T Space'}
                onClick={props.onTown}
              >
                Visit {town.name}
              </button>
            )}
            {way && !w.encounter && !w.coach && (
              <button
                type="button"
                class="bar-go"
                aria-keyshortcuts={town || targeted ? undefined : 'Space'}
                onClick={props.onEnter}
              >
                Enter {way.name}
                {way.level !== null && ` (for level ${way.level})`}
              </button>
            )}
            {road && !w.encounter && !w.coach && (
              <button type="button" class="bar-go" onClick={props.onCross}>
                Take {road.name}
              </button>
            )}
            {!w.encounter && tools}
          </div>
          {w.encounter && (
            <PopOut label="Encounter">
              <EncounterPanel
                tools={tools}
                world={w}
                onFight={props.onFight}
                onLeave={props.onLeave}
                onChange={props.onChange}
              />
            </PopOut>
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
            <PopOut label={w.coach ? 'Coach' : 'Quarter plan'} modal onEscape={closePlan}>
              <div class="exploration-popup">
                {w.coach ? (
                  <CoachPanel
                    world={w}
                    onRide={() => {
                      closePlan();
                      ride();
                    }}
                  />
                ) : (
                  <QuarterPanel
                    world={w}
                    members={able}
                    guides={w.npcs
                      .filter((n) => n.hp > 0 && typeOf(data, n)?.role === 'guide')
                      .map((n) => ({ id: n.id, name: n.name }))}
                    plan={current}
                    canHike={w.destination !== null}
                    destination={
                      destination
                        ? {
                            label: destination.dungeon ?? destination.lair ?? destination.label,
                            hexes: routeLength,
                          }
                        : null
                    }
                    noQuests={openQuests(w).length === 0}
                    onPlan={choose}
                    onHike={hike}
                    onCamp={camp}
                    onPass={() => {
                      closePlan();
                      pass();
                    }}
                    onTravel={() => {
                      closePlan();
                      travel();
                    }}
                    onNearestTown={nearestTown}
                    travelled={travelled?.at === stamp ? travelled.text : null}
                    spacePlays={targeted}
                  />
                )}
                <button type="button" onClick={closePlan}>
                  Close
                </button>
              </div>
            </PopOut>
          )}
        </div>
      </div>
      <footer class="exploration-party">
        <PartyPanel members={w.members} strip onMember={(id) => props.onOpen('character', id)} />
      </footer>
    </div>
  );
}
