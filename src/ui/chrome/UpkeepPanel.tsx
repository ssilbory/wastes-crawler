import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { upkeepView } from '../../render/mod-view.ts';
import './mod-bench.css';

/** Who keeps up the crew's mods and how many more they could, and what's lapsed (CWN 2.8.3). */
export function UpkeepPanel(props: { ctx: WastesContext; world: WastesWorld }) {
  const { techs, rows } = upkeepView(props.ctx, props.world);
  return (
    <section class="sheet mod-upkeep" aria-label="Mod upkeep">
      <h2>Mod upkeep</h2>
      <p class="hint">
        Each night the techs keep up the mods they could build, oldest first. Past their room, the
        newest lapse.
      </p>
      <p>{techs.length > 0 ? `Mods kept up: ${techs.join(' · ')}` : 'No one aboard has Fix.'}</p>
      {rows.length === 0 ? (
        <p>Nothing needs upkeep.</p>
      ) : (
        <ul>
          {rows.map((r, i) => (
            <li key={i}>
              {r.label} · <span class={r.bad ? 'not-working' : undefined}>{r.state}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
