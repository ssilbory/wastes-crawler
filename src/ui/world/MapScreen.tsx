import { foundSitesIn } from '../../game/world/hidden-sites.ts';
import { useCallback, useMemo, useState } from 'preact/hooks';
import { describeDate } from '../../game/world/calendar.ts';
import { crowns, lootText } from '../../render/town-view.ts';
import type { World } from '../../game/world/types.ts';
import { headForTown, route, setDestination, suggestPlan } from '../../game/world/plans.ts';
import { regionMap } from '../../game/world/region.ts';
import { hexKey } from '../../rules/hex.ts';
import { hexCells, mapPixels } from '../../render/hex-view.ts';
import { data } from '../builder/data.ts';
import { HEX_SIZE, HexMap } from './HexMap.tsx';
import { ZoomFrame } from './ZoomFrame.tsx';
import { knownBounds, mapDisplay } from '../../render/map-zoom.ts';
import { dayTint } from '../../render/hex-art.ts';
import { PartyPanel } from './PartyPanel.tsx';
import { EncounterPanel } from './EncounterPanel.tsx';
import { RevivePopOut, useReviveAsk } from './HealerPanel.tsx';
import { ScreenWindows } from './ScreenWindows.tsx';
import { DeadPopOut, useDeadAsk } from './DeadAsk.tsx';
import { SurrenderPopOut, surrenderOpen } from './SurrenderPanel.tsx';
import { FreedPopOut, freedOpen } from './FreedPanel.tsx';
import { LockPopOut } from './LockPopOut.tsx';
import { PopOut } from './PopOut.tsx';
import { useKeys } from '../keys.ts';
import { useSettings } from '../settings-store.ts';
import { KeyHelp } from './KeyHelp.tsx';
import { MAP_KEYS } from '../../render/key-help.ts';
import { openQuests } from './QuestLog.tsx';
import type { PartyScreen } from './PartyButtons.tsx';
import { JournalPanel } from './JournalPanel.tsx';
import { questPlaces, revealedHexes } from '../../render/quest-view.ts';
import { CoachPanel } from './CoachPanel.tsx';
import { QuarterPanel } from './QuarterPanel.tsx';
import { typeOf } from '../../game/world/npcs.ts';
import { entrancesIn, wayDownHere } from '../../game/dungeon/ruins.ts';
import type { QuarterPlan } from '../../game/world/types.ts';
import { grovesHere } from '../../game/world/groves.ts';
import { useMedia, PHONE_LANDSCAPE } from '../media.ts';
import { campMarkers } from '../../render/siege-view.ts';

const stampOf = (w: World) => `${w.day}/${w.quarter}/${hexKey(w.position)}`;

export function MapScreen(props: {
  world: World;
  version: number;
  onChange: () => void;
  onPass: (plan: QuarterPlan) => void;
  /** Travels on toward the destination (travel-on.ts); returns why it stopped. */
  onTravel: () => string;
  onFight: () => void;
  onLeave: () => void;
  onTown: () => void;
  onOpen: (screen: PartyScreen, memberId?: string) => void;
  onRide: () => void;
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
  const [showPlan, setShowPlan] = useState(false);
  const closePlan = useCallback(() => setShowPlan(false), []);
  // Asks about reviving the fallen before the party moves on (Sam's call).
  const revive = useReviveAsk(w);
  // Then about the dead, where someone can question or raise them (Sam's call).
  const dead = useDeadAsk(w);
  const deadOpen = dead.offer !== null && !revive.open && !surrenderOpen(w);
  const map = regionMap(data, w.region);
  const [plan, setPlan] = useState<{ version: number; plan: QuarterPlan } | null>(null);
  const current = plan?.version === props.version ? plan.plan : suggestPlan(w, data);
  const choose = (p: QuarterPlan) => setPlan({ version: props.version, plan: p });
  // Why Travel on stopped, shown until the party is somewhere else or time moves on.
  const [travelled, setTravelled] = useState<{ at: string; text: string } | null>(null);
  const stamp = stampOf(w);
  const travel = () => setTravelled({ text: props.onTravel(), at: stampOf(w) });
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
  const { width, height } = mapPixels(map, HEX_SIZE);
  const found = foundSitesIn(w, data, w.region);
  // Ruins found by exploring are ways down like any other.
  const entrances = [
    ...entrancesIn(data, w.region, w.rumors),
    ...found.filter((s) => s.kind === 'ruin'),
  ];
  // The hexes change only with the world, so picking a plan or zooming reuses them.
  const cells = useMemo(
    () =>
      hexCells(
        map,
        w,
        route(w, data),
        HEX_SIZE,
        // A freed captive's home is marked like a quest's goal, and shows through the fog.
        questPlaces(w, data),
        entrances,
        grovesHere(w, data),
        revealedHexes(w, data),
        found.filter((s) => s.kind === 'lair'),
        campMarkers(w, data),
      ),
    [w, props.version],
  );
  const destination = cells.find((c) => c.destination);
  const routeLength = destination ? cells.filter((c) => c.route).length : 0;
  // Zooming in from the whole map closes in on the party.
  const party = cells.find((c) => c.party);
  const partyFocus = party
    ? westUp
      ? { x: 1 - party.cy / height, y: party.cx / width }
      : { x: party.cx / width, y: party.cy / height }
    : null;
  const display = mapDisplay({ width, height }, wideOverlandMaps, westUp);
  // It opens on what the party knows, with a few hexes of fog about it, not the whole chart.
  const bounds = knownBounds(cells, { width, height }, HEX_SIZE * 3);
  const known =
    westUp && bounds
      ? { x0: 1 - bounds.y1, x1: 1 - bounds.y0, y0: bounds.x0, y1: bounds.x1 }
      : bounds;
  const town = map.siteAt(w.position);
  const here = town?.name ?? map.terrainAt(w.position).name;
  const way = wayDownHere(w, data);
  const road = map.exitAt(w.position);
  // G travels on, H and C pick the plan, Q plays the quarter out, T visits the town. Space plays the quarter out
  // toward a targeted hex, hiking or camping as planned (Sam's call); with no hex targeted, it
  // visits the town or goes down the way here. Only while the quarter's plan is on show, so never
  // over an encounter or on a coach.
  const planning = !w.encounter && !w.coach;
  const pass = () => props.onPass(current);
  const canPlan = !w.encounter && !revive.open && !surrenderOpen(w) && !deadOpen;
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
  return (
    <div class="world map-screen exploration">
      <header class="world-bar exploration-readouts">
        <div>
          <small>Location</small>
          <strong>
            {here} ({hexKey(w.position)})
          </strong>
          <span class="location-region">{map.name}</span>
        </div>
        <div>
          <small>Target</small>
          <strong>
            {target}
            {routeLength > 0 && ` · ${routeLength} hex${routeLength === 1 ? '' : 'es'}`}
          </strong>
        </div>
        <div>
          <small>Status</small>
          <span class="date">{describeDate(data.content.overlandRules, w.day, w.quarter)}</span>
          <span>
            Rations {w.rations ? `d${w.rations}` : '0'} · Water {w.water ? `d${w.water}` : '0'}
          </span>
          <span>
            Purse: {crowns(w.purse)} · Loot: {lootText(w.loot)}
          </span>
        </div>
      </header>
      <div class="world-main">
        <div class="world-left">
          <ZoomFrame
            key={String(westUp)}
            class="map-wrap"
            pan
            focus={partyFocus}
            start={known}
            size={display}
            finerZoom={finerMapZoom}
          >
            <HexMap
              cells={cells}
              width={width}
              height={height}
              display={display}
              tint={dayTint(w.quarter)}
              onPick={(col, row) => {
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
              <button type="button" onClick={props.onRide}>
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
            <JournalPanel world={w} compact />
            <KeyHelp rows={MAP_KEYS} />
          </div>
          {travelled?.at === stamp && (
            <p class="exploration-feedback" role="status">
              {travelled.text}
            </p>
          )}
          {w.encounter && (
            <PopOut label="Encounter">
              <EncounterPanel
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
          {freedOpen(w) && !revive.open && !surrenderOpen(w) && !deadOpen && (
            <FreedPopOut world={w} onChange={props.onChange} />
          )}
          <LockPopOut
            world={w}
            hidden={revive.open || surrenderOpen(w) || deadOpen}
            onChange={props.onChange}
          />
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
                      props.onRide();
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
