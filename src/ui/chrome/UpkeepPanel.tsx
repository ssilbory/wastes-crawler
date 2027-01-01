import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { upkeepView } from '../../render/mod-view.ts';
import { ListDetail } from '../ListDetail.tsx';
import './mod-bench.css';

/** Who keeps up the crew's mods and how many more they could, and what's lapsed (CWN 2.8.3). */
export function UpkeepPanel(props: { ctx: WastesContext; world: WastesWorld }) {
  const { techs, rows } = upkeepView(props.ctx, props.world);
  return (
    <section class="panel wastes-panel mod-upkeep" aria-label="Mod upkeep">
      <h2 class="sr-only">Mod upkeep</h2>
      <ListDetail
        label="Mods to keep up"
        items={rows.map((r, i) => ({
          ...r,
          key: `${i}`,
          name: r.label,
          line: `${r.label} · ${r.state}`,
        }))}
        note="Each night the techs keep up the mods they could build, oldest first. Past their room, the newest lapse."
        text={(r) => (
          <>
            <p class={r.bad ? 'not-working' : undefined}>{r.state}</p>
            <p>
              {techs.length > 0 ? `Mods kept up: ${techs.join(' · ')}` : 'No one aboard has Fix.'}
            </p>
          </>
        )}
      />
    </section>
  );
}
