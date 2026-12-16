import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { enterSite } from '../../game/cwn/crawl/walk.ts';
import { viewOf } from '../../game/cwn/wastes/map.ts';
import { scout, scouts } from '../../game/cwn/wastes/scout.ts';
import { siteHere } from '../../game/cwn/wastes/sites.ts';
import { takeExit, type Payment } from '../../game/cwn/wastes/travel.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Hex } from '../../rules/hex.ts';
import type { Rng } from '../../rules/rng.ts';
import { PopOut } from '../world/PopOut.tsx';
import { Terrain } from './WastesTerrain.tsx';
import { LeadsPanel } from './LadderPanels.tsx';
import { RoadLog } from './RoadLog.tsx';
import { FuelBarter } from './FuelBarter.tsx';
import { FuelPurchase } from './FuelPurchase.tsx';
import { FreedPrompt } from './FreedPrompt.tsx';
import { CampPlanPanel } from './CampPlanPanel.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

export type MapPopup = 'here' | 'camp' | 'leads' | 'legend' | 'log';

const TITLES: Record<MapPopup, string> = {
  here: 'Here',
  camp: 'Camp',
  leads: 'Leads',
  legend: 'Legend',
  log: 'Road log',
};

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
            <svg class="legend-hex" viewBox="-19 -17 38 34" aria-hidden="true">
              <Terrain glyph={t.glyph} />
            </svg>
            {t.name}
            {t.passable ? '' : ' (impassable)'}
          </li>
        ))}
      </ul>
      <p class="hint">
        Cyan brackets mark your rig. Twin towers mark a gate, a water tower marks a settlement and a
        down arrow marks a crawl site. Look for a gold drop over a wreck to siphon fuel. Highways
        have yellow center lines. Follow the dashed outlines to your destination. A dotted green
        outline marks a settlement with new work for you. Dark hexes are unexplored. Drag to pan,
        and use − and + (or Ctrl and the wheel) to zoom.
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
        {exit && (
          <button type="button" onClick={() => act((w, rng) => takeExit(ctx, w, rng))}>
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
      {here?.services.fuel && (
        <FuelPurchase
          ctx={ctx}
          world={world}
          credits={here.services.credits}
          payment={props.pay}
          onPayment={props.onPay}
          play={act}
        />
      )}
      <FuelBarter ctx={ctx} world={world} play={act} />
    </section>
  );
}

/**
 * The map's popups, one at a time: what can be done here, the camp plan, the leads, the legend,
 * and the road log. An action here closes the popup before it plays.
 */
export function WastesMapPopups(props: {
  ctx: WastesContext;
  world: WastesWorld;
  open: MapPopup | null;
  play: Play;
  pay: Payment;
  onPay: (p: Payment) => void;
  onClose: () => void;
  /** Picks a hex to drive to. */
  onCourse: ((to: Hex) => void) | null;
  onTown: (() => void) | null;
}) {
  const { ctx, world, open, onClose } = props;
  if (!open) return <FreedPrompt ctx={ctx} world={world} play={props.play} />;
  const act = (fn: Parameters<Play>[0]) => {
    onClose();
    props.play(fn);
  };
  const { onCourse, onTown } = props;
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
        {open === 'camp' && <CampPlanPanel ctx={ctx} world={world} act={act} play={props.play} />}
        {open === 'leads' && (
          <LeadsPanel
            ctx={ctx}
            world={world}
            onCourse={
              onCourse &&
              ((to) => {
                onClose();
                onCourse(to);
              })
            }
          />
        )}
        {open === 'legend' && <Legend ctx={ctx} world={world} />}
        {open === 'log' && <RoadLog world={world} lines={20} />}
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
    </PopOut>
  );
}
