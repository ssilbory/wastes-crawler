import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { operatorLook } from '../../render/pixel/operator.ts';
import { cwn } from './data.ts';
import { OperatorPortrait } from './OperatorPortrait.tsx';

/**
 * The crew along the bottom of the map and the crawl, one card an operator: hit points, a gauge,
 * and Frail or Infected under them, red under half health (party-strip.css).
 */
export function CrewStrip(props: { world: WastesWorld; onCharacter: (id: string) => void }) {
  const w = props.world;
  return (
    <footer class="exploration-party">
      <section class="party-panel party-strip wastes-crew" aria-label="Crew">
        <h2 class="sr-only">Crew</h2>
        <ul>
          {w.crew.map((o) => {
            const frail = w.frail.some((f) => f.id === o.id);
            const sick = w.infected.includes(o.id);
            const percent = Math.round((Math.max(0, o.hp) / o.maxHp) * 100);
            const look = operatorLook(cwn, o);
            const chips = [frail && 'Frail', sick && 'Infected'].filter(
              (t): t is string => typeof t === 'string',
            );
            return (
              <li
                key={o.id}
                class={o.hp < o.maxHp / 2 || chips.length > 0 ? 'hud-warn' : undefined}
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
                      <span key={t} class="chip">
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
