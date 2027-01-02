import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { hireGuard } from '../../game/cwn/wastes/guards.ts';
import { aboard } from '../../game/cwn/wastes/passengers.ts';
import { rigStats, type WastesContext } from '../../game/cwn/wastes/world.ts';
import { hireRows, payTime, wageText } from '../../render/guard-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { ListDetail } from '../ListDetail.tsx';

/** Guards for hire by the day here (Sam's calls, Hired guards), and what the crew's cost a day. */
export function GuardsPanel(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
}) {
  const { ctx, world, play } = props;
  return (
    <section class="panel wastes-panel" aria-label="Hire guards">
      <h2 class="sr-only">Hire guards</h2>
      <ListDetail
        label="For hire"
        items={hireRows(ctx, world)}
        note={`Each takes a seat: ${aboard(world)} of the rig’s ${rigStats(ctx, world).crew} are taken. The first day is paid on hiring, then ${payTime(ctx, world)}, in bullets and then scrap. Guards fight beside the crew, keep watch over a parked rig, and get no XP, loot, or gear.`}
        text={(r) => (
          <>
            <p>{r.stats}.</p>
            {r.problem && <p class="hint">{r.problem}</p>}
          </>
        )}
        actions={(r) => (
          <button
            type="button"
            disabled={r.problem !== null}
            aria-label={`Hire: ${r.name}`}
            onClick={() => play((w, rng) => hireGuard(ctx, w, r.key, rng))}
          >
            Hire
          </button>
        )}
      />
      <p class="hint panel-note">{wageText(ctx, world)}</p>
    </section>
  );
}
