import type { LogLine } from '../LogWindow.tsx';

const KEYS = 'Keys: 1–9, 0 orders · ↑ ↓ weapon · ← → crew';
const ENDING = 'Everyone has acted. The turn is ending.';
const OVER = 'Everyone has acted. End turn when ready.';

/**
 * The line beside the turn row: why an order was refused, else that the turn is over, else the
 * keys. On a phone, whose log is behind a button, what the last step logged stands in for the
 * keys, and an unseen log reads out every line of it.
 */
export function BattleNote(props: {
  message: string | null;
  lines: readonly LogLine[];
  phone: boolean;
  /** Orders can be given. */
  live: boolean;
  /** The log itself shows in place of the orders. */
  idle: boolean;
  /** Every operator has finished, and whether the turn is about to end by itself. */
  over: boolean;
  ending: boolean;
}) {
  const { message, lines, phone, live, idle, over, ending } = props;
  const says = ending ? ENDING : over ? OVER : KEYS;
  const fresh = lines.filter((l) => l.fresh);
  const latest = fresh.length > 0 ? fresh : lines.slice(-1);
  const told = latest
    .slice(-2)
    .map((l) => l.text)
    .join(' ');
  const note = over ? says : told;
  return (
    <>
      {phone && (
        <ol class="sr-only" role="log" aria-live="polite" aria-label="Latest in the fight">
          {latest.map((l) => (
            <li key={l.key}>{l.text}</li>
          ))}
        </ol>
      )}
      {/* The wait before the turn ends has a voice of its own (DoneButton.tsx). */}
      {phone && (
        <p class="sr-only" aria-live="polite">
          {over && !ending && OVER}
        </p>
      )}
      {message && (
        <p class="battle-note error" role="alert">
          {message}
        </p>
      )}
      {!message && phone && !idle && (
        <p class="battle-note" title={note} aria-hidden="true">
          {note}
        </p>
      )}
      {!message && !phone && live && (
        // All three hold the line's width, so the row beside it never moves.
        <p class="battle-note turn-says">
          {[KEYS, ENDING, OVER].map((text) => (
            <span key={text} class={text === KEYS ? 'turn-keys' : undefined} hidden={text !== says}>
              {text}
            </span>
          ))}
        </p>
      )}
    </>
  );
}

/** The same beside a fight on foot's log: nothing at all when there's nothing to say. */
export function FootNote(props: { message: string | null; over: boolean; ending: boolean }) {
  if (props.message)
    return (
      <p class="battle-note error" role="alert">
        {props.message}
      </p>
    );
  return props.over ? <p class="battle-note turn-says">{props.ending ? ENDING : OVER}</p> : null;
}
