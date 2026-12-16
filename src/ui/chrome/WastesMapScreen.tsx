import type { ComponentChildren } from 'preact';
import { useCallback, useEffect, useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { chase, type ChaseResult } from '../../game/cwn/wastes/road.ts';
import { route, viewOf } from '../../game/cwn/wastes/map.ts';
import { scouts } from '../../game/cwn/wastes/scout.ts';
import { siteHere } from '../../game/cwn/wastes/sites.ts';
import {
  fittedTank,
  rigDesign,
  rigStats,
  type WastesContext,
} from '../../game/cwn/wastes/world.ts';
import { chaseScene, rigCar, type ChaseScene } from '../../render/chase-view.ts';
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
import { dollars } from './data.ts';
import { EncounterPanel, roadGetaway } from './EncounterPanel.tsx';
import { WastesChart, WastesMarkers } from './WastesChart.tsx';
import { drivingLight, WastesSky } from './WastesSky.tsx';
import { TerrainDefs } from './WastesTerrain.tsx';
import { WastesMapActions } from './WastesMapActions.tsx';
import { LOW_FUEL } from '../../game/cwn/wastes/journey.ts';
import { fuelExit, NO_FUEL, type Payment } from '../../game/cwn/wastes/travel.ts';
import { WastesMapPopups, type MapPopup } from './WastesMapPopups.tsx';
import { Readouts } from './WastesReadouts.tsx';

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
  onCharacter: (id: string) => void;
  onTown: (() => void) | null;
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
  // The last chase's dice, kept on screen until the crew drives on or fights (phase 9d).
  const [last, setLast] = useState<{ scene: ChaseScene; result: ChaseResult } | null>(null);
  const play: Play = (fn) => {
    endDrive();
    setLast(null);
    props.play(fn);
  };
  const scene = chaseScene(ctx, world);
  const shown = last ?? (scene ? { scene, result: null } : null);
  const runChase = () =>
    props.play((w, rng) => {
      const r = chase(ctx, w, rng);
      if (typeof r === 'string') return r;
      if (scene) setLast({ scene, result: r });
      roadGetaway(w);
      return null;
    });
  const view = viewOf(ctx.content, world.map);
  const enc = world.encounter;
  const away = dest !== null && hexKey(dest) !== hexKey(world.position);
  const path = away ? route(view, world.position, dest, ctx.content.travel) : [];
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
    if (busy) setPopup((p) => (p === 'here' || p === 'camp' ? null : p));
  }, [busy]);
  const somethingHere =
    !!siteHere(ctx, world) || !!view.exit(world.position) || scouts(ctx, world).length > 0;
  const per = ctx.content.travel.stepsPerDay;
  const light = drivingLight(world.steps, per);
  const rigHp = rigStats(ctx, world).hp;
  const hexes = path ? `${path.length} hex${path.length === 1 ? '' : 'es'}` : 'no route';
  return (
    <div class="world map-screen exploration wastes-exploration">
      {/* The legend still uses the terrain symbols while a chase replaces the map. */}
      <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
        <TerrainDefs />
      </svg>
      <Readouts
        heading={`${view.map.name}: day ${world.day}`}
        location={
          <span>
            {wastesHexInfo(ctx, world, world.position, []).title} ({hexKey(world.position)})
          </span>
        }
        target={away ? `${info.title} · ${hexes}` : 'None'}
        status={
          <>
            <span>
              <span title="Eighths of the day left for driving">
                {per - world.steps}/{per} of the day left
              </span>
              {' · '}
              <span title="Fuel in the tank, and in jerrycans">
                Fuel {world.rig.fuel.toFixed(1)}/{fittedTank(ctx, world)} +{' '}
                {world.rig.spare.toFixed(1)}
              </span>
            </span>
            <span>
              <span class={world.rig.hp < rigHp / 2 ? 'hud-warn' : undefined}>
                Rig {world.rig.hp}/{rigHp}
              </span>
              {' · '}
              {world.stash.bullets} bullets · {world.stash.scrap} scrap ·{' '}
              {dollars(world.crew.reduce((s, o) => s + o.cash, 0))}
            </span>
          </>
        }
        tabs={props.tabs}
      />
      <div class="world-main">
        <div class="world-left" data-light={light}>
          {!shown && <WastesSky light={light} day={world.day} />}
          {shown ? (
            <ChaseScreen scene={shown.scene} result={shown.result}>
              {enc ? (
                <EncounterPanel
                  ctx={ctx}
                  world={world}
                  play={play}
                  onFight={(fromRig) => {
                    setLast(null);
                    props.onFight(fromRig);
                  }}
                  onRun={runChase}
                />
              ) : (
                <div class="actions">
                  <button type="button" onClick={() => setLast(null)}>
                    Drive on
                  </button>
                </div>
              )}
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
                      art={rigCar(ctx, rigDesign(ctx, world)).art}
                    />
                  ),
                }}
              />
            </ZoomFrame>
          )}
          <section class="wastes-hex-info" aria-label="Hex">
            <h2>{info.title}</h2>
            <ul class="hex-info">
              {info.lines.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </section>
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
            somethingHere={somethingHere}
            onOpen={setPopup}
          />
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
            <PopOut label="Encounter">
              <div class="exploration-popup">
                <EncounterPanel ctx={ctx} world={world} play={play} onFight={props.onFight} />
              </div>
            </PopOut>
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
          <WastesMapPopups
            ctx={ctx}
            world={world}
            open={popup}
            play={play}
            pay={pay}
            onPay={setPay}
            onClose={closePopup}
            onCourse={busy ? null : pick}
            onTown={props.onTown}
          />
        </div>
      </div>
      <CrewStrip world={world} onCharacter={props.onCharacter} />
    </div>
  );
}
