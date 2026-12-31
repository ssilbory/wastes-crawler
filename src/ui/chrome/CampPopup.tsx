import { useState } from 'preact/hooks';
import type { CampJob, CampPlan, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { confirmPlan, planFor } from '../../game/cwn/wastes/camp-plan.ts';
import { livePicks } from '../../game/cwn/wastes/mod-crew.ts';
import { modTeams, openProjects } from '../../game/cwn/wastes/mod-projects.ts';
import { present } from '../../game/cwn/wastes/party.ts';
import { camp } from '../../game/cwn/wastes/travel.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { campView, type CampOption } from '../../render/camp-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { Pages } from '../Pages.tsx';
import { Popup } from '../Popup.tsx';
import { Tabs, panelProps } from '../tabs.tsx';
import { CampMods } from './CampMods.tsx';
import { KeptPanels } from '../KeptPanels.tsx';
import './wastes-page.css';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

const TABS = ['jobs', 'mods'] as const;

/** An option's value in a row's select: its job, the mod job with the project's serial. */
const valueOf = (o: CampOption): string => (o.project ? `${o.job}:${o.project}` : o.job);

/**
 * Making camp: a job for each operator, from the last plan or the suggested one (rules: Chrome
 * Camp), and the mods the crew could build tonight. The plan is kept while either tab shows.
 */
export function CampPopup(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  onClose: () => void;
}) {
  const { ctx, world, play, onClose } = props;
  const view = campView(ctx, world);
  const [tab, setTab] = useState<(typeof TABS)[number]>('jobs');
  const [plan, setPlan] = useState<CampPlan>(() => planFor(ctx, world));
  const [modWork, setModWork] = useState(() => world.modWork);
  // A project called off here must not leave its picks to the next one with its serial.
  const live = livePicks(world, modWork);
  if (Object.keys(live).length < Object.keys(modWork).length) setModWork(live);
  const open = openProjects(ctx, world);
  const teams = modTeams(
    present(world).filter((o) => plan[o.id] === 'mod'),
    open,
    modWork,
  );
  /** A row's choice, as its select's value. */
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
  const night = (
    <button
      type="button"
      class="create"
      onClick={() => {
        onClose();
        play((w, rng) => {
          confirmPlan(ctx, w, plan, modWork);
          return camp(ctx, w, rng, plan);
        });
      }}
    >
      Camp for the night
    </button>
  );
  const panels = {
    jobs: () => (
      <Pages label="Jobs for tonight" foot={night}>
        {view.notes.map((n) => (
          <p key={n} class="hint">
            {n}
          </p>
        ))}
        <div class="camp-jobs">
          {view.rows.map((r) => (
            <label key={r.id}>
              <span>
                {r.name}
                {/* The select says it too, but a phone cuts that off. */}
                <small class="camp-check" aria-hidden="true">
                  {r.options.find((o) => valueOf(o) === chosen(r))?.check}
                </small>
              </span>
              <select
                disabled={!r.canWork}
                value={chosen(r)}
                onChange={(e) => choose(r.id, e.currentTarget.value)}
              >
                {r.options.map((o) => (
                  <option key={valueOf(o)} value={valueOf(o)}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </Pages>
    ),
    mods: () => (
      <CampMods ctx={ctx} world={world} play={play} foot={night} plan={plan} onNight={onClose} />
    ),
  };
  return (
    <Popup
      size="screen"
      class="wastes-popup camp-popup"
      label="Camp"
      title="Camp"
      onClose={onClose}
    >
      <Tabs
        id="camp"
        label="Camp"
        selected={tab}
        onSelect={setTab}
        fallback="select"
        tabs={[
          { key: 'jobs', label: 'Jobs' },
          {
            key: 'mods',
            label: `Weapon and armor mods${open.length > 0 ? ` (${open.length} under way)` : ''}`,
          },
        ]}
      />
      <div class="wastes-panel-fill" {...panelProps('camp', tab)}>
        <KeptPanels keys={TABS} shown={tab} panel={(key) => panels[key]()} />
      </div>
    </Popup>
  );
}
