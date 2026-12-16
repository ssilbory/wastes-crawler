import type { LogLine } from '../LogWindow.tsx';

/**
 * The line beside the turn row: why an order was refused, else the keys. On a phone, whose log is
 * behind a button, it is the end of what the last step logged, and an unseen log reads out every
 * line of it.
 */
export function BattleNote(props: {
  message: string | null;
  lines: readonly LogLine[];
  phone: boolean;
  /** Orders can be given. */
  live: boolean;
  /** The log itself shows in place of the orders. */
  idle: boolean;
}) {
  const { message, lines, phone, live, idle } = props;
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
        <p class="battle-note turn-keys">Keys: 1–9, 0 orders · ↑ ↓ weapon · ← → crew</p>
      )}
    </>
  );
}
