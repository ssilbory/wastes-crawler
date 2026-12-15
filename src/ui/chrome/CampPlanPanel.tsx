import { useState } from 'preact/hooks';
import type { CampJob, CampPlan, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { confirmPlan, planFor } from '../../game/cwn/wastes/camp-plan.ts';
import { camp } from '../../game/cwn/wastes/travel.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { campView } from '../../render/camp-view.ts';
import type { Rng } from '../../rules/rng.ts';

type Act = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** A job for each operator, from the last plan or the suggested one (rules: Chrome Camp). */
export function CampPlanPanel(props: { ctx: WastesContext; world: WastesWorld; act: Act }) {
  const { ctx, world } = props;
  const view = campView(ctx, world);
  const [plan, setPlan] = useState<CampPlan>(() => planFor(ctx, world));
  return (
    <section class="sheet wastes-camp" aria-label="Camp">
      <h2>Camp</h2>
      {view.notes.map((n) => (
        <p key={n} class="hint">
          {n}
        </p>
      ))}
      <div class="roles">
        {view.rows.map((r) => (
          <label key={r.id}>
            {r.name}{' '}
            <select
              disabled={!r.canWork}
              value={plan[r.id] ?? 'sleep'}
              onChange={(e) =>
                setPlan({ ...plan, [r.id]: (e.target as HTMLSelectElement).value as CampJob })
              }
            >
              {r.options.map((o) => (
                <option key={o.job} value={o.job}>
                  {o.label}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <button
        type="button"
        class="create"
        onClick={() =>
          props.act((w, rng) => {
            confirmPlan(w, plan);
            return camp(ctx, w, rng, plan);
          })
        }
      >
        Camp for the night
      </button>
    </section>
  );
}
