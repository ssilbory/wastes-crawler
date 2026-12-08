import { useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { enterSite } from '../../game/cwn/crawl/walk.ts';
import { travelTo } from '../../game/cwn/wastes/journey.ts';
import { chase, type ChaseResult } from '../../game/cwn/wastes/road.ts';
import { route, viewOf } from '../../game/cwn/wastes/map.ts';
import { scout, scouts } from '../../game/cwn/wastes/scout.ts';
import { siteHere } from '../../game/cwn/wastes/sites.ts';
import { camp, driveTo, refuel, takeExit, type Payment } from '../../game/cwn/wastes/travel.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { chaseScene, type ChaseScene } from '../../render/chase-view.ts';
import { wastesHexInfo } from '../../render/wastes-info.ts';
import { wastesCells, wastesPixels } from '../../render/wastes-view.ts';
import { knownBounds, mapDisplay } from '../../render/map-zoom.ts';
import { hexKey, type Hex } from '../../rules/hex.ts';
import type { Rng } from '../../rules/rng.ts';
import { useSettings } from '../settings-store.ts';
import { HexMap, HEX_SIZE } from '../world/HexMap.tsx';
import { ZoomFrame } from '../world/ZoomFrame.tsx';
import { ChaseScreen } from './ChaseScreen.tsx';
import { EncounterPanel } from './EncounterPanel.tsx';
import { LeadsPanel } from './LadderPanels.tsx';
import { RoadLog } from './RoadLog.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** A hex's outline, for the legend's swatches. */
const SWATCH = '10,0 5,8.66 -5,8.66 -10,0 -5,-8.66 5,-8.66';

/** The terrains on this map, with their swatches, and what the map's marks mean. */
function Legend(props: { ctx: WastesContext; world: WastesWorld }) {
  const view = viewOf(props.ctx.content, props.world.map);
  const glyphs = new Set(view.map.terrain.join(''));
  const terrains = props.ctx.content.terrains.filter((t) => glyphs.has(t.glyph));
  return (
    <details class="wastes-legend">
      <summary>Legend</summary>
      <ul>
        {terrains.map((t) => (
          <li key={t.glyph}>
            <svg class="legend-hex" viewBox="-11 -10 22 20" aria-hidden="true">
              <g class={`t-${t.art}`}>
                <polygon points={SWATCH} />
              </g>
            </svg>
            {t.name}
            {t.passable ? '' : ' (impassable)'}
          </li>
        ))}
      </ul>
      <p class="hint">
        The rig sits on its hex; towns, gates, and sites show their marks; a highway runs in a dark
        band; the route is dotted to the destination. Grey hexes are unexplored. Drag to pan, and
        use − and + (or Ctrl and the wheel) to zoom.
      </p>
    </details>
  );
}

/**
 * The wastes map (Sam's calls, phase 9b): the map filling the screen with zoom and pan, and beside
 * it the picked hex, what can be done, the leads, the legend, and the log.
 */
export function WastesMapScreen(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  message: string | null;
  onFight: () => void;
  onTown: (() => void) | null;
}) {
  const { ctx, world } = props;
  const { wideOverlandMaps, finerMapZoom } = useSettings();
  const [dest, setDest] = useState<Hex | null>(null);
  // The last chase's dice, kept on screen until the crew drives on or fights (phase 9d).
  const [last, setLast] = useState<{ scene: ChaseScene; result: ChaseResult } | null>(null);
  const play: Play = (fn) => {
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
      return null;
    });
  const [pay, setPay] = useState<Payment>('bullets');
  const view = viewOf(ctx.content, world.map);
  const here = siteHere(ctx, world);
  const exit = view.exit(world.position);
  const enc = world.encounter;
  const away = dest !== null && hexKey(dest) !== hexKey(world.position);
  const path = away ? route(view, world.position, dest, ctx.content.travel) : [];
  const cells = wastesCells(world, ctx.content, path ?? [], away ? dest : null, HEX_SIZE);
  const { width, height } = wastesPixels(ctx.content, world.map, HEX_SIZE);
  const display = mapDisplay({ width, height }, wideOverlandMaps);
  const rig = cells.find((c) => c.party);
  const focus = rig ? { x: rig.cx / width, y: rig.cy / height } : null;
  // Open on the land the crew has seen, with some of the dark around it.
  const known = knownBounds(cells, { width, height }, HEX_SIZE * 6);
  const info = wastesHexInfo(ctx, world, dest ?? world.position, path);
  const busy = world.over || enc !== null;
  return (
    <div class="wastes-main">
      {shown ? (
        <ChaseScreen scene={shown.scene} result={shown.result}>
          {enc ? (
            <EncounterPanel
              ctx={ctx}
              world={world}
              play={play}
              onFight={() => {
                setLast(null);
                props.onFight();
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
            onPick={(col, row) => setDest({ col, row })}
          />
        </ZoomFrame>
      )}
      <aside class="wastes-side" aria-label="Orders">
        {world.over && (
          <section class="sheet" aria-label="Game over">
            <h2>The end of the road</h2>
            <p>The crew is lost in the wastes.</p>
            <a href="#/chrome/wastes">Overland saves</a>
          </section>
        )}
        {enc && !shown && !world.over && (
          <section class="sheet" aria-label="On the road">
            <EncounterPanel ctx={ctx} world={world} play={play} onFight={props.onFight} />
          </section>
        )}
        <section class="sheet" aria-label="Hex">
          {!busy && (
            <div class="actions">
              {away && path !== null && (
                <button type="button" onClick={() => play((w, rng) => travelTo(ctx, w, dest, rng))}>
                  Travel there
                </button>
              )}
              {away && path !== null && (
                <button type="button" onClick={() => play((w, rng) => driveTo(ctx, w, dest, rng))}>
                  Drive today only
                </button>
              )}
              <button type="button" onClick={() => play((w, rng) => camp(ctx, w, rng))}>
                Make camp
              </button>
            </div>
          )}
          {props.message && (
            <p class="error" role="alert">
              {props.message}
            </p>
          )}
          <h2>{info.title}</h2>
          <ul class="hex-info">
            {info.lines.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        </section>
        {!busy && (here || exit || scouts(ctx, world).length > 0) && (
          <section class="sheet" aria-label="Here">
            <h2>Here</h2>
            <div class="actions">
              {props.onTown && here && (
                <button type="button" onClick={props.onTown}>
                  Visit {here.name}
                </button>
              )}
              {here?.kind === 'crawl' && (
                <button type="button" onClick={() => play((w) => enterSite(ctx, w))}>
                  Go into {here.name}
                </button>
              )}
              {here?.services.fuel && (
                <button type="button" onClick={() => play((w) => refuel(ctx, w, pay))}>
                  Fill up
                </button>
              )}
              {here?.services.fuel && (
                <select
                  aria-label="Pay in"
                  value={pay}
                  onChange={(e) => setPay((e.target as HTMLSelectElement).value as Payment)}
                >
                  <option value="bullets">bullets</option>
                  <option value="scrap">scrap</option>
                  {here.services.credits && <option value="credits">credits</option>}
                </select>
              )}
              {exit && (
                <button type="button" onClick={() => play((w) => takeExit(ctx, w))}>
                  Take {exit.name}
                </button>
              )}
              {scouts(ctx, world).map((s) => (
                <button
                  key={`${s.operator}:${s.drone}`}
                  type="button"
                  onClick={() => play((w, rng) => scout(ctx, w, s.operator, s.drone, rng))}
                >
                  Scout with {s.name}
                </button>
              ))}
            </div>
          </section>
        )}
        {!world.over && <LeadsPanel ctx={ctx} world={world} />}
        <Legend ctx={ctx} world={world} />
        <RoadLog world={world} lines={12} />
      </aside>
    </div>
  );
}
