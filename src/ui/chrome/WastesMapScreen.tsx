import type { ComponentChildren } from 'preact';
import { useCallback, useEffect, useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { route, viewOf } from '../../game/cwn/wastes/map.ts';
import { siteHere } from '../../game/cwn/wastes/sites.ts';
import { rigDesign, type WastesContext } from '../../game/cwn/wastes/world.ts';
import { partyArt, rigCar } from '../../render/chase-view.ts';
import { partyVehicle } from '../../game/cwn/wastes/party.ts';
import { jobTargets } from '../../render/job-view.ts';
import { nextPlaces } from '../../render/next-jobs.ts';
import { wastesHexInfo } from '../../render/wastes-info.ts';
import { wastesCells, wastesPixels } from '../../render/wastes-view.ts';
import { knownBounds, mapDisplay, turnsWestUp } from '../../render/map-zoom.ts';
import { hexKey, type Hex } from '../../rules/hex.ts';
import type { Rng } from '../../rules/rng.ts';
import { PHONE_LANDSCAPE, useMedia } from '../media.ts';
import { useSettings } from '../settings-store.ts';
import { HexMap, HEX_SIZE } from '../world/HexMap.tsx';
import { PopOut } from '../world/PopOut.tsx';
import { ZoomFrame } from '../world/ZoomFrame.tsx';
import { ChaseScreen } from './ChaseScreen.tsx';
import { CrewStrip } from './CrewStrip.tsx';
import { EncounterActions, EncounterPanel, EncounterText } from './EncounterPanel.tsx';
import { NoteBox } from './NoteBox.tsx';
import { useChase } from './use-chase.ts';
import { WastesChart, WastesMarkers } from './WastesChart.tsx';
import { drivingLight, WastesSky } from './WastesSky.tsx';
import { TerrainDefs } from './WastesTerrain.tsx';
import { WastesMapActions } from './WastesMapActions.tsx';
import { LOW_FUEL } from '../../game/cwn/wastes/journey.ts';
import { paceOf } from '../../game/cwn/wastes/pace.ts';
import { fuelExit, NO_FUEL, type Payment } from '../../game/cwn/wastes/travel.ts';
import { WastesMapCards, WastesMapWindows, type MapPopup } from './WastesMapPopups.tsx';
import { WastesMapReadouts } from './WastesMapReadouts.tsx';
import type { OpenSheet } from './CharacterDialog.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** The wastes map on one screen: readouts, the map with the picked hex, actions, and crew. */
export function WastesMapScreen(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  message: string | null;
  tabs: ComponentChildren;
  /** The hex picked, and picking another. */
  dest: Hex | null;
  onPick: (hex: Hex) => void;
  onFight: (fromRig: boolean) => void;
  onCharacter: OpenSheet;
  onTown: (() => void) | null;
  /** The parked rig's button, while the crew is split. */
  parked: ComponentChildren;
  onLeave: () => void;
}) {
  const { ctx, world, dest } = props;
  const { wideOverlandMaps, finerMapZoom } = useSettings();
  const landscape = useMedia(PHONE_LANDSCAPE);
  const reduced = useMedia('(prefers-reduced-motion: reduce)');
  const [trail, setTrail] = useState<Hex[] | null>(null);
  const endDrive = useCallback(() => setTrail(null), []);
  useEffect(() => {
    if (reduced) endDrive();
  }, [reduced]);
  const pick = (hex: Hex) => {
    endDrive();
    props.onPick(hex);
  };
  const [popup, setPopup] = useState<MapPopup | null>(null);
  const [pay, setPay] = useState<Payment>('bullets');
  const closePopup = useCallback(() => setPopup(null), []);
  const chase = useChase(ctx, world, props.play);
  const { shown } = chase;
  const play: Play = (fn) => {
    endDrive();
    chase.clear();
    props.play(fn);
  };
  const view = viewOf(ctx.content, world.map);
  const enc = world.encounter;
  const away = dest !== null && hexKey(dest) !== hexKey(world.position);
  const path = away ? route(view, world.position, dest, paceOf(ctx, world)) : [];
  const work = nextPlaces(ctx, world);
  const cells = wastesCells(
    world,
    ctx.content,
    path ?? [],
    away ? dest : null,
    HEX_SIZE,
    jobTargets(ctx, world),
    work,
  );
  const { width, height } = wastesPixels(ctx.content, world.map, HEX_SIZE);
  const westUp = turnsWestUp({ width, height }, wideOverlandMaps, landscape);
  const display = mapDisplay({ width, height }, wideOverlandMaps, westUp);
  const rig = cells.find((c) => c.party);
  const focus = rig
    ? westUp
      ? { x: 1 - rig.cy / height, y: rig.cx / width }
      : { x: rig.cx / width, y: rig.cy / height }
    : null;
  // Open on the land the crew has seen, with some of the dark around it.
  const bounds = knownBounds(cells, { width, height }, HEX_SIZE * 1.4);
  const known =
    westUp && bounds
      ? { x0: 1 - bounds.y1, x1: 1 - bounds.y0, y0: bounds.x0, y1: bounds.x1 }
      : bounds;
  const info = wastesHexInfo(ctx, world, dest ?? world.position, path, work);
  const busy = world.over || enc !== null;
  const exit = busy ? null : fuelExit(ctx, world, path?.[0]);
  const stranded = exit && !exit.reachable;
  const alternative = exit?.routeBlocked && exit.reachable;
  // Fuel advice follows the current route, even when auto-travel just stopped overnight.
  const low = props.message === LOW_FUEL;
  const error = !low && props.message !== NO_FUEL && props.message;
  // Nothing can be done here once the road or the game's end takes over.
  useEffect(() => {
    if (busy) setPopup((p) => (p === 'here' || p === 'camp' || p === 'drive' ? null : p));
  }, [busy]);
  // Split, the party walks at its hex even while foes at the parked rig are being fought.
  const foot = world.away !== null && partyVehicle(world) === null;
  const per = ctx.content.travel.stepsPerDay;
  const light = drivingLight(world.steps, per);
  const hexes = path ? `${path.length} hex${path.length === 1 ? '' : 'es'}` : 'no route';
  return (
    <div class="world map-screen exploration wastes-exploration">
      {/* The legend still uses the terrain symbols while a chase replaces the map. */}
      <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
        <TerrainDefs />
      </svg>
      <WastesMapReadouts
        ctx={ctx}
        world={world}
        target={away ? `${info.title} · ${hexes}` : 'None'}
        parked={props.parked}
        tabs={props.tabs}
      />
      <div class="world-main">
        <div class="world-left" data-light={light}>
          {!shown && <WastesSky light={light} day={world.day} />}
          {shown ? (
            <ChaseScreen scene={shown.scene} result={shown.result}>
              <EncounterText ctx={ctx} world={world} />
            </ChaseScreen>
          ) : (
            <ZoomFrame
              key={String(westUp)}
              class="map-wrap wastes-map"
              pan
              focus={focus}
              start={known}
              size={display}
              finerZoom={finerMapZoom}
            >
              <HexMap
                cells={cells}
                width={width}
                height={height}
                display={display}
                label={view.map.name}
                onPick={(col, row) => pick({ col, row })}
                chart={{
                  land: <WastesChart cells={cells} width={width} height={height} westUp={westUp} />,
                  markers: (
                    <WastesMarkers
                      cells={cells}
                      trail={reduced ? null : trail}
                      onStop={endDrive}
                      westUp={westUp}
                      foot={foot}
                      art={rigCar(ctx, rigDesign(ctx, world)).art}
                      ride={partyArt(ctx, world)}
                      convoy={world.away ? 0 : world.fleet.length}
                    />
                  ),
                }}
              />
            </ZoomFrame>
          )}
          {!shown && (
            <NoteBox
              class="wastes-hex-info"
              label="Hex"
              heading={info.title}
              lines={info.lines}
              onMore={() => setPopup('hex')}
            />
          )}
          {shown ? (
            <div class="exploration-actions wastes-actions" role="group" aria-label="Encounter">
              {enc ? (
                <EncounterActions
                  ctx={ctx}
                  world={world}
                  play={play}
                  onFight={(fromRig) => {
                    chase.clear();
                    props.onFight(fromRig);
                  }}
                  onRun={chase.run}
                />
              ) : (
                <button type="button" class="create" onClick={chase.clear}>
                  Drive on
                </button>
              )}
            </div>
          ) : (
            <WastesMapActions
              onDrive={(path) => {
                if (!reduced) setTrail(path);
              }}
              alternative={
                alternative ? { label: hexKey(alternative), select: () => pick(alternative) } : null
              }
              ctx={ctx}
              world={world}
              play={play}
              to={away && path !== null && !exit?.routeBlocked ? dest : null}
              busy={busy}
              onOpen={setPopup}
            />
          )}
          {error ? (
            <p class="exploration-feedback" role="alert">
              {error}
            </p>
          ) : (
            (stranded || exit?.routeBlocked || low) && (
              <p class="exploration-feedback" role="status">
                {stranded
                  ? 'Stranded. Scavenge fuel for one day to reach a nearby hex.'
                  : exit?.routeBlocked
                    ? 'Too little fuel for this route. Select a reachable hex instead.'
                    : path?.length
                      ? 'Fuel is low. Use Drive today only for a shorter trip.'
                      : 'Fuel is low. Pick a nearby destination.'}
                {siteHere(ctx, world)?.services.fuel && ' You can buy fuel under Here.'}
              </p>
            )
          )}
          {enc && !shown && !world.over && (
            <EncounterPanel ctx={ctx} world={world} play={play} onFight={props.onFight} />
          )}
          {world.over && (
            <PopOut label="Game over">
              <div class="exploration-popup">
                <h2>The end of the road</h2>
                <p>The crew is lost in the wastes.</p>
                <a href="#/chrome/wastes">Overland saves</a>
              </div>
            </PopOut>
          )}
          <WastesMapCards
            ctx={ctx}
            world={world}
            open={popup}
            play={play}
            pay={pay}
            onPay={setPay}
            onClose={closePopup}
            onTown={props.onTown}
            onLeave={props.onLeave}
            onDrive={() => setPopup('drive')}
            hex={info}
          />
        </div>
      </div>
      <CrewStrip ctx={ctx} world={world} onCharacter={props.onCharacter} />
      <WastesMapWindows
        ctx={ctx}
        world={world}
        open={popup}
        play={play}
        onClose={closePopup}
        onCourse={busy ? null : pick}
      />
    </div>
  );
}
