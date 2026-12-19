import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { viewOf } from '../../game/cwn/wastes/map.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import {
  crewSummary,
  hudCrew,
  hudEveryone,
  hudVehicles,
  type HudMember,
} from '../../render/campaign-view.ts';
import { holdings } from '../../render/split-view.ts';
import { useMedia } from '../media.ts';
import { useSettings } from '../settings-store.ts';
import { CrewPopup } from './CrewPopup.tsx';
import { dollars } from './data.ts';
import { WastesTabs, type WastesScreen } from './WastesReadouts.tsx';
import './wastes-hud.css';

const chip = (m: { id: string; text: string; hurt: boolean }) => (
  <span key={m.id} class={m.hurt ? 'hud-chip hud-warn' : 'hud-chip'}>
    {m.text}
  </span>
);

/** The crew by name while they fit the bar, else a button that counts them and their guards. */
function HudCrew(props: {
  crew: readonly HudMember[];
  everyone: readonly HudMember[];
  onOpen: () => void;
}) {
  const { crew, everyone } = props;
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
          class={everyone.some((m) => m.hurt) ? 'secondary hud-warn' : 'secondary'}
          onClick={props.onOpen}
        >
          {crewSummary(everyone)}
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
  /** The parked rig's button, while the crew is split. */
  parked: ComponentChildren;
  onScreen: (s: WastesScreen) => void;
}) {
  const { ctx, world: w } = props;
  const [listing, setListing] = useState(false);
  const per = ctx.content.travel.stepsPerDay;
  const crew = hudCrew(w);
  const has = holdings(ctx, w);
  const { map } = viewOf(ctx.content, w.map);
  const large = useSettings().textSize === 'large';
  const compact = useMedia(`(max-width: ${large ? 1500 : props.parked ? 1350 : 1150}px)`);
  return (
    <section class={compact ? 'wastes-hud compact' : 'wastes-hud'} aria-label="Status">
      <h1 title={map.name}>{map.name}</h1>
      <div class="hud-stats">
        <span class="hud-chip hud-day">Day {w.day}</span>
        <span class="hud-chip" title={has.dayTitle}>
          {per - w.steps}/{per} day left
        </span>
        <span class="hud-chip" title={has.fuelTitle}>
          {has.fuel}
        </span>
        {hudVehicles(ctx, w).map(chip)}
        <span class="hud-chip">
          {has.bullets} bullets · {has.scrap} scrap · {dollars(has.cash)}
        </span>
        {props.parked}
      </div>
      <HudCrew crew={crew} everyone={hudEveryone(ctx, w)} onOpen={() => setListing(true)} />
      <WastesTabs
        crew={w.crew}
        screen={props.screen}
        town={props.town}
        onCreateOperator={null}
        onScreen={props.onScreen}
        compact
      />
      {listing && <CrewPopup ctx={ctx} world={w} onClose={() => setListing(false)} />}
    </section>
  );
}
