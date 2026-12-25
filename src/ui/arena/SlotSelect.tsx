import type { ComponentChildren } from 'preact';

/**
 * The menu for one formation slot. On a phone a menu cuts its choice short, so the name is written
 * over it, on as many lines as it takes, beside the slot's number (setup.css).
 */
export function SlotSelect(props: {
  row: string;
  /** From 1. A rear slot stands behind the front slot of its number. */
  number: number;
  value: string;
  name: string;
  onPick: (id: string) => void;
  children: ComponentChildren;
}) {
  return (
    <span class="slot-pick">
      <select
        aria-label={`${props.row}, slot ${props.number}`}
        value={props.value}
        onChange={(e) => props.onPick((e.target as HTMLSelectElement).value)}
      >
        {props.children}
      </select>
      <span class="slot-chosen" aria-hidden="true">
        <b>{props.number}</b> {props.name}
      </span>
    </span>
  );
}
