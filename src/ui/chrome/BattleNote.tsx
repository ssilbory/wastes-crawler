import type { LogLine } from '../LogWindow.tsx';

const KEYS = 'Keys: 1–9, 0 orders · ↑ ↓ weapon · ← → crew';
const ENDING = 'Everyone has acted. The turn is ending.';
const OVER = 'Everyone has acted. End turn when ready.';

/**
 * The line beside the turn row: why an order was refused, else that the turn is over, else the
 * keys. On a phone, whose log is behind a button, it is the end of what the last step logged, and
 * an unseen log reads out every line of it.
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
  const note = latest
    .slice(-2)
    .map((l) => l.text)
    .join(' ');
  return (
    <>
      {phone && (
        <ol class="sr-only" role="log" aria-live="polite" aria-label="Latest in the fight">
          {latest.map((l) => (
            <li key={l.key}>{l.text}</li>
          ))}
        </ol>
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
