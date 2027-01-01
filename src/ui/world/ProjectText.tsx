import { hireJourneyman, settleCaptive } from '../../game/world/institutions.ts';
import { buildDay, startBuild } from '../../game/world/project-building.ts';
import { askHelp } from '../../game/world/project-help.ts';
import type { TownResult } from '../../game/world/services.ts';
import type { World } from '../../game/world/types.ts';
import type { ProjectView } from '../../render/project-view.ts';
import { data } from '../builder/data.ts';

type Act = (r: TownResult) => void;

/** A project in full: what it is, what stands against it, and the work besides its Renown. */
export function ProjectText(props: {
  world: World;
  project: ProjectView;
  ally: string | null;
  act: Act;
}) {
  const { world: w, project: p, ally, act } = props;
  if (p.done)
    return (
      <>
        <p>{p.ending}</p>
        <p class="hint">
          {p.shut ? 'Shut by a strike for now: ' : ''}
          {p.effect}
        </p>
        {p.trouble && <p class="bump">{p.trouble} mean to strike back.</p>}
        {p.institution && !p.institution.specialist && (
          <p class="hint">It opens once {p.institution.wanted} settles there.</p>
        )}
      </>
    );
  return (
    <>
      {/* A narrow list cuts this off its row. */}
      <p class="hint">
        {p.renown} of {p.difficulty} Renown so far.
      </p>
      <p>{p.text}</p>
      {p.blocked && <p class="hint">{p.blocked}</p>}
      <p class="hint">
        Worked from {p.place}.{' '}
        {p.opposition ? `Against it: ${p.opposition}.` : 'No one stands against it.'}
      </p>
      {p.adventures.length > 0 && (
        <ul class="setting-notes">
          {p.adventures.map((a) => (
            <li key={a.name} class={a.done ? 'gone' : undefined}>
              {a.name}: {a.done ? 'done' : `takes ${a.percent}% off`}
            </li>
          ))}
        </ul>
      )}
      <p class="hint">When done: {p.effect}</p>
      <Staff world={w} project={p} act={act} />
      {p.help && (
        <p class="hint">
          {ally}' help: {p.help}.
        </p>
      )}
      <Building world={w} project={p} act={act} />
      {!p.askBlocked && (
        <div class="button-lines">
          <button type="button" onClick={() => act(askHelp(w, data, p.id))}>
            Ask {ally} to help
          </button>
        </div>
      )}
    </>
  );
}

/** Who will run an institution, or how to find them here. */
function Staff({ world: w, project: p, act }: { world: World; project: ProjectView; act: Act }) {
  const i = p.institution;
  if (!i) return null;
  if (i.specialist) return <p class="hint">{i.specialist} will run it.</p>;
  return (
    <div class="button-lines" role="group" aria-label={`Staff ${p.name}`}>
      <p class="hint">Needs {i.wanted}.</p>
      {i.hireBlocked ? (
        <p class="hint">{i.hireBlocked}</p>
      ) : (
        <button type="button" onClick={() => act(hireJourneyman(w, data, p.id))}>
          Hire {i.wanted} ({i.fee} crowns)
        </button>
      )}
      {i.settlers.map((n) => (
        <button key={n.id} type="button" onClick={() => act(settleCaptive(w, data, n.id, p.id))}>
          Ask {n.name} to stay and run it
        </button>
      ))}
    </div>
  );
}

/** Its building work: the materials to pay for, then the days on site. */
function Building({ world: w, project: p, act }: { world: World; project: ProjectView; act: Act }) {
  const b = p.build;
  if (!b) return null;
  return (
    <div class="button-lines" role="group" aria-label={`Build ${p.name}`}>
      <p class="hint">
        Building work:{' '}
        {b.daysLeft === null
          ? `${b.crowns} crowns of materials, then ${b.days} days`
          : b.daysLeft === 0
            ? 'done'
            : `${b.daysLeft} of ${b.days} days left`}
        .
      </p>
      {b.blocked ? (
        <p class="hint">{b.blocked}</p>
      ) : b.daysLeft === null ? (
        <button type="button" onClick={() => act(startBuild(w, data, p.id))}>
          Pay for the materials
        </button>
      ) : (
        b.daysLeft > 0 && (
          <button type="button" onClick={() => act(buildDay(w, data, p.id))}>
            Spend a day building
          </button>
        )
      )}
    </div>
  );
}
