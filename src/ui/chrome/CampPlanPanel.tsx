import { useState } from 'preact/hooks';
import type { CampJob, CampPlan, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { confirmPlan, planFor } from '../../game/cwn/wastes/camp-plan.ts';
import { livePicks } from '../../game/cwn/wastes/mod-crew.ts';
import { modTeams, openProjects } from '../../game/cwn/wastes/mod-projects.ts';
import { camp } from '../../game/cwn/wastes/travel.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { campView } from '../../render/camp-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { CampMods } from './CampMods.tsx';

type Act = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** A job for each operator, from the last plan or the suggested one (rules: Chrome Camp). */
export function CampPlanPanel(props: {
  ctx: WastesContext;
  world: WastesWorld;
  act: Act;
  /** Plays an action with the panel left open. */
  play: Act;
}) {
  const { ctx, world } = props;
  const view = campView(ctx, world);
  const [plan, setPlan] = useState<CampPlan>(() => planFor(ctx, world));
  const [modWork, setModWork] = useState(() => world.modWork);
  // A project called off here must not leave its picks to the next one with its serial.
  const live = livePicks(world, modWork);
  if (Object.keys(live).length < Object.keys(modWork).length) setModWork(live);
  const teams = modTeams(
    world.crew.filter((o) => plan[o.id] === 'mod'),
    openProjects(ctx, world),
    modWork,
  );
  /** A row's choice: its job, the mod job with the project's serial. */
  const chosen = (r: (typeof view.rows)[number]): string => {
    const job = plan[r.id] ?? 'sleep';
    if (job !== 'mod') return job;
    const project = teams.get(r.id)?.project;
    return project ? `mod:${project.serial}` : 'sleep';
  };
  const choose = (id: string, value: string) => {
    const [job, serial] = value.split(/:(.*)/) as [CampJob, string?];
    setPlan({ ...plan, [id]: job });
    if (serial) setModWork({ ...modWork, [id]: serial });
  };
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
              value={chosen(r)}
              onChange={(e) => choose(r.id, (e.target as HTMLSelectElement).value)}
            >
              {r.options.map((o) => {
                const value = o.project ? `${o.job}:${o.project}` : o.job;
                return (
                  <option key={value} value={value}>
                    {o.label}
                  </option>
                );
              })}
            </select>
          </label>
        ))}
      </div>
      <button
        type="button"
        class="create"
        onClick={() =>
          props.act((w, rng) => {
            confirmPlan(ctx, w, plan, modWork);
            return camp(ctx, w, rng, plan);
          })
        }
      >
        Camp for the night
      </button>
      <CampMods ctx={ctx} world={world} play={props.play} />
    </section>
  );
}
