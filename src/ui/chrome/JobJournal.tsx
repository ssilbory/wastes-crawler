import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { dropJob } from '../../game/cwn/jobs/board.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { dropWarning, jobJournal, type JobNote } from '../../render/job-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { captiveNotes } from '../../render/passenger-view.ts';
import type { Hex } from '../../rules/hex.ts';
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

/** Points the map at where something in the journal leads, if that is elsewhere on this map. */
export function SetCourse(props: {
  name: string;
  to: Hex | null;
  onCourse: ((to: Hex) => void) | null;
}) {
  const { to, onCourse } = props;
  if (!to || !onCourse) return null;
  return (
    <button
      type="button"
      class="secondary"
      aria-label={`Set course for ${props.name}`}
      onClick={() => onCourse(to)}
    >
      Set course
    </button>
  );
}

/**
 * The jobs taken, those under way first, and the captives on their way home. Without `play` and
 * `onCourse` (in a fight or a site) none can be dropped or driven to.
 */
export function JobJournal(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play | null;
  onCourse: ((to: Hex) => void) | null;
}) {
  const { ctx, world, play, onCourse } = props;
  const notes = jobJournal(ctx, world);
  const captives = captiveNotes(ctx, world);
  if (notes.length + captives.length === 0) return <p>No contracts accepted.</p>;
  return (
    <ul class="job-list">
      {captives.map((c) => (
        <li key={c.id}>
          <h3>{c.name}</h3>
          <p>Rescued</p>
          <p>{c.text}</p>
          <p>{c.where}</p>
          <SetCourse name={c.name} to={c.course} onCourse={onCourse} />
        </li>
      ))}
      {notes.map((n) => (
        <li key={n.id}>
          <JobEntry note={n} />
          <SetCourse name={n.name} to={n.course} onCourse={onCourse} />
          {play && n.status !== 'Completed' && (
            <ConfirmButton
              class="secondary"
              label={`Abandon ${n.name}`}
              confirm={dropWarning(world, n.id)}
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
