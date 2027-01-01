import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { buyLead } from '../../game/cwn/wastes/hideouts.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { leadRows } from '../../render/raid-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { ListDetail } from '../ListDetail.tsx';

/** Leads to the raider camps on this map, bought in bullets and then scrap (Sam's calls, Raider camps). */
export function CampLeadsPanel(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
}) {
  const { ctx, world, play } = props;
  return (
    <section class="panel wastes-panel" aria-label="Camp leads">
      <h2 class="sr-only">Camp leads</h2>
      <ListDetail
        label="Raider camps"
        items={leadRows(ctx, world)}
        note="A bought lead puts the camp on the map. Park the rig nearby and go on foot, best by night, or drive in from beside it."
        text={(r) => (
          <>
            <p>{r.detail}</p>
            {r.problem && <p class="hint">{r.problem}</p>}
          </>
        )}
        actions={(r) => (
          <button
            type="button"
            disabled={r.problem !== null}
            aria-label={`Buy the lead: ${r.name}`}
            onClick={() => play((w) => buyLead(ctx, w, r.key))}
          >
            Buy the lead
          </button>
        )}
      />
    </section>
  );
}
