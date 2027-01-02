import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { crewSummary, hudEveryone, stripFits } from '../../render/campaign-view.ts';
import { placeTag } from '../../render/split-view.ts';
import { operatorLook } from '../../render/pixel/operator.ts';
import { CrewPopup } from './CrewPopup.tsx';
import { onPhone, useFightLayout } from '../fight-layout.ts';
import { cwn } from './data.ts';
import { OperatorPortrait } from './OperatorPortrait.tsx';
import type { OpenSheet } from './CharacterDialog.tsx';

/**
 * The crew along the bottom of the map and the crawl, one card an operator: hit points, a gauge,
 * and Frail or Infected under them, red under half health (party-strip.css). More than the strip
 * has room for are a button that lists them.
 */
export function CrewStrip(props: {
  ctx: WastesContext;
  world: WastesWorld;
  onCharacter: OpenSheet;
}) {
  const w = props.world;
  const box = useRef<HTMLElement>(null);
  const phone = onPhone(useFightLayout());
  const [fits, setFits] = useState(true);
  const [listing, setListing] = useState(false);
  useLayoutEffect(() => {
    const measure = () => {
      if (!box.current) return;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const width = box.current.clientWidth;
      setFits(stripFits(w.crew.length, { width, window: innerHeight, rem, phone }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const el of [box.current, document.documentElement]) if (el) observer.observe(el);
    return () => observer.disconnect();
  }, [w.crew.length, phone]);
  if (!fits) {
    const crew = hudEveryone(props.ctx, w);
    return (
      <footer ref={box} class="exploration-party crew-summary">
        <button
          type="button"
          class={crew.some((m) => m.hurt) ? 'hud-warn' : undefined}
          aria-haspopup="dialog"
          onClick={() => setListing(true)}
        >
          {crewSummary(crew)}
        </button>
        {listing && (
          <CrewPopup
            ctx={props.ctx}
            world={w}
            onClose={() => setListing(false)}
            onCharacter={props.onCharacter}
          />
        )}
      </footer>
    );
  }
  return (
    <footer ref={box} class="exploration-party">
      <section class="party-panel party-strip wastes-crew" aria-label="Crew">
        <h2 class="sr-only">Crew</h2>
        <ul>
          {w.crew.map((o) => {
            const frail = w.frail.some((f) => f.id === o.id);
            const sick = w.infected.includes(o.id);
            const percent = Math.round((Math.max(0, o.hp) / o.maxHp) * 100);
            const look = operatorLook(cwn, o);
            const ills = [frail && 'Frail', sick && 'Infected'].filter(
              (t): t is string => typeof t === 'string',
            );
            const place = placeTag(w, o.id);
            const chips = place ? [...ills, place] : ills;
            return (
              <li
                key={o.id}
                class={o.hp < o.maxHp / 2 || ills.length > 0 ? 'hud-warn' : undefined}
                title={[`${o.name}, level ${o.level}`, ...chips].join(' · ')}
              >
                <OperatorPortrait look={look} />
                <span class="member-head">
                  <strong>{o.name}</strong>
                  <span class="slot-stats">
                    HP {o.hp}/{o.maxHp}
                  </span>
                </span>
                <span class={`hp-bar ${look.health}`} aria-hidden="true">
                  <span style={{ width: `${percent}%` }} />
                </span>
                {chips.length > 0 && (
                  <span class="conditions">
                    {chips.map((t) => (
                      <span key={t} class={t === place ? 'chip chip-place' : 'chip'}>
                        {t}
                      </span>
                    ))}
                  </span>
                )}
                <button
                  type="button"
                  class="party-member-open"
                  aria-label={`Open ${o.name}'s character sheet`}
                  onClick={() => props.onCharacter(o.id)}
                />
              </li>
            );
          })}
        </ul>
      </section>
    </footer>
  );
}
