import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { enterSite } from '../../game/cwn/crawl/walk.ts';
import { viewOf } from '../../game/cwn/wastes/map.ts';
import { scout, scouts } from '../../game/cwn/wastes/scout.ts';
import { siteHere } from '../../game/cwn/wastes/sites.ts';
import { refuel, takeExit, type Payment } from '../../game/cwn/wastes/travel.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';
import { PopOut } from '../world/PopOut.tsx';
import { LeadsPanel } from './LadderPanels.tsx';
import { RoadLog } from './RoadLog.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

export type MapPopup = 'here' | 'leads' | 'legend' | 'log';

const TITLES: Record<MapPopup, string> = {
  here: 'Here',
  leads: 'Leads',
  legend: 'Legend',
  log: 'Road log',
};

/** A hex's outline, for the legend's swatches. */
const SWATCH = '10,0 5,8.66 -5,8.66 -10,0 -5,-8.66 5,-8.66';

/** The terrains on this map, with their swatches, and what the map's marks mean. */
function Legend(props: { ctx: WastesContext; world: WastesWorld }) {
  const view = viewOf(props.ctx.content, props.world.map);
  const glyphs = new Set(view.map.terrain.join(''));
  const terrains = props.ctx.content.terrains.filter((t) => glyphs.has(t.glyph));
  return (
    <section class="sheet wastes-legend" aria-label="Legend">
      <h2>Legend</h2>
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
    </section>
  );
}

/** What can be done on the rig's hex: a town, a site, fuel, a highway off the map, a scout. */
function HereActions(props: {
  ctx: WastesContext;
  world: WastesWorld;
  act: (fn: Parameters<Play>[0]) => void;
  pay: Payment;
  onPay: (p: Payment) => void;
  onTown: (() => void) | null;
}) {
  const { ctx, world, act } = props;
  const here = siteHere(ctx, world);
  // A stop that takes no credits falls back to bullets.
  const pay = props.pay === 'credits' && !here?.services.credits ? 'bullets' : props.pay;
  const exit = viewOf(ctx.content, world.map).exit(world.position);
  return (
    <section class="sheet" aria-label="Here">
      <h2>Here</h2>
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
        {here?.services.fuel && (
          <button type="button" onClick={() => act((w) => refuel(ctx, w, pay))}>
            Fill up
          </button>
        )}
        {here?.services.fuel && (
          <select
            aria-label="Pay in"
            value={pay}
            onChange={(e) => props.onPay((e.target as HTMLSelectElement).value as Payment)}
          >
            <option value="bullets">bullets</option>
            <option value="scrap">scrap</option>
            {here.services.credits && <option value="credits">credits</option>}
          </select>
        )}
        {exit && (
          <button type="button" onClick={() => act((w) => takeExit(ctx, w))}>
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
      </div>
    </section>
  );
}

/**
 * The map's popups, one at a time: what can be done here, the leads, the legend, and the road
 * log. An action here closes the popup before it plays.
 */
export function WastesMapPopups(props: {
  ctx: WastesContext;
  world: WastesWorld;
  open: MapPopup | null;
  play: Play;
  pay: Payment;
  onPay: (p: Payment) => void;
  onClose: () => void;
  onTown: (() => void) | null;
}) {
  const { ctx, world, open, onClose } = props;
  if (!open) return null;
  const act = (fn: Parameters<Play>[0]) => {
    onClose();
    props.play(fn);
  };
  const onTown = props.onTown;
  return (
    <PopOut label={TITLES[open]} modal onEscape={onClose}>
      <div class="exploration-popup">
        {open === 'here' && (
          <HereActions
            ctx={ctx}
            world={world}
            act={act}
            pay={props.pay}
            onPay={props.onPay}
            onTown={
              onTown &&
              (() => {
                onClose();
                onTown();
              })
            }
          />
        )}
        {open === 'leads' && <LeadsPanel ctx={ctx} world={world} />}
        {open === 'legend' && <Legend ctx={ctx} world={world} />}
        {open === 'log' && <RoadLog world={world} lines={20} />}
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
    </PopOut>
  );
}
