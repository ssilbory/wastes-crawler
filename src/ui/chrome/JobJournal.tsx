import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { dropJob } from '../../game/cwn/jobs/board.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { jobJournal, type JobNote } from '../../render/job-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { ConfirmButton } from '../confirm.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** One job taken: how far along it is, what to do next, and where. */
export function JobEntry(props: { note: JobNote }) {
  const { note } = props;
  return (
    <>
      <h3>{note.name}</h3>
      <p>{note.status}</p>
      <p>{note.text}</p>
      {note.where && <p>{note.where}</p>}
    </>
  );
}

/** The jobs taken, those under way first; without `play` (in a fight or a site) none can be dropped. */
export function JobJournal(props: { ctx: WastesContext; world: WastesWorld; play: Play | null }) {
  const { ctx, world, play } = props;
  const notes = jobJournal(ctx, world);
  if (notes.length === 0) return <p>No contracts accepted.</p>;
  return (
    <ul class="job-list">
      {notes.map((n) => (
        <li key={n.id}>
          <JobEntry note={n} />
          {play && n.status !== 'Completed' && (
            <ConfirmButton
              class="secondary"
              label={`Abandon ${n.name}`}
              confirm={
                world.stash.cargo.some((c) => c.job === n.id)
                  ? 'Abandon it, and its cargo'
                  : 'Abandon this job'
              }
              onConfirm={() => play((w) => dropJob(ctx, w, n.id))}
            >
              Abandon
            </ConfirmButton>
          )}
        </li>
      ))}
    </ul>
  );
}
