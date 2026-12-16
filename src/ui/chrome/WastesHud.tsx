import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { viewOf } from '../../game/cwn/wastes/map.ts';
import { fittedTank, type WastesContext } from '../../game/cwn/wastes/world.ts';
import { crewSummary, hudCrew, hudVehicles, type HudMember } from '../../render/campaign-view.ts';
import { useMedia } from '../media.ts';
import { Pager } from '../Pager.tsx';
import { Popup } from '../Popup.tsx';
import { useSettings } from '../settings-store.ts';
import { dollars } from './data.ts';
import { WastesTabs, type WastesScreen } from './WastesReadouts.tsx';
import './wastes-hud.css';

const chip = (m: { id: string; text: string; hurt: boolean }) => (
  <span key={m.id} class={m.hurt ? 'hud-chip hud-warn' : 'hud-chip'}>
    {m.text}
  </span>
);

/** The crew by name while they fit the bar, else a button that lists them. */
function HudCrew(props: { crew: readonly HudMember[]; onOpen: () => void }) {
  const { crew } = props;
  const box = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLSpanElement>(null);
  const [fits, setFits] = useState(true);
  useLayoutEffect(() => {
    const measure = () => {
      if (box.current && copy.current)
        setFits(copy.current.offsetWidth <= box.current.clientWidth + 1);
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const el of [box.current, copy.current]) if (el) observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={box} class="hud-crew">
      <div class="hud-crew-copy" aria-hidden="true">
        <span ref={copy} class="hud-crew-names">
          {crew.map(chip)}
        </span>
      </div>
      {fits ? (
        <span class="hud-crew-names" role="group" aria-label="Crew">
          {crew.map(chip)}
        </span>
      ) : (
        <button
          type="button"
          class={crew.some((m) => m.hurt) ? 'secondary hud-warn' : 'secondary'}
          onClick={props.onOpen}
        >
          {crewSummary(crew)}
        </button>
      )}
    </div>
  );
}

/**
 * The bar across the top of the town and crew pages (Sam's call, phase 9b): the map and day, time
 * left, fuel, the rig, money, the crew, and the way between the map, the crew, and a town.
 */
export function WastesHud(props: {
  ctx: WastesContext;
  world: WastesWorld;
  screen: WastesScreen;
  town: string | null;
  onScreen: (s: WastesScreen) => void;
}) {
  const { ctx, world: w } = props;
  const [listing, setListing] = useState(false);
  const per = ctx.content.travel.stepsPerDay;
  const crew = hudCrew(w);
  const large = useSettings().textSize === 'large';
  const compact = useMedia(`(max-width: ${large ? 1500 : 1150}px)`);
  return (
    <section class={compact ? 'wastes-hud compact' : 'wastes-hud'} aria-label="Status">
      <h1>
        {viewOf(ctx.content, w.map).map.name}: day {w.day}
      </h1>
      <div class="hud-stats">
        <span class="hud-chip" title="Eighths of the day left for driving">
          {per - w.steps}/{per} day left
        </span>
        <span class="hud-chip" title="Fuel in the tank, and in jerrycans">
          Fuel {w.rig.fuel.toFixed(1)}/{fittedTank(ctx, w)} + {w.rig.spare.toFixed(1)}
        </span>
        {hudVehicles(ctx, w).map(chip)}
        <span class="hud-chip">
          {w.stash.bullets} bullets · {w.stash.scrap} scrap ·{' '}
          {dollars(w.crew.reduce((s, o) => s + o.cash, 0))}
        </span>
      </div>
      <HudCrew crew={crew} onOpen={() => setListing(true)} />
      <WastesTabs
        crew={w.crew}
        screen={props.screen}
        town={props.town}
        onCreateOperator={null}
        onScreen={props.onScreen}
        compact
      />
      {listing && (
        <Popup size="screen" label="Crew" title="Crew" onClose={() => setListing(false)}>
          <Pager
            label="The crew’s hit points"
            items={crew}
            keyOf={(m) => m.id}
            row={(m) => <span class={m.hurt ? 'hud-warn' : undefined}>{m.text}</span>}
          />
        </Popup>
      )}
    </section>
  );
}
