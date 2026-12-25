import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';

/** The question a first press asks, with the focus on Keep, so a held key is harmless. */
export function Confirm(props: {
  /** Said before the buttons, when `confirm` alone doesn't tell what is at stake. */
  question?: string | undefined;
  confirm: string;
  onConfirm: () => void;
  onKeep: () => void;
}) {
  const keep = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => keep.current?.focus(), []);
  return (
    <span class="confirm" role="group" aria-label={props.question ?? 'Are you sure?'}>
      {props.question && <span class="confirm-question">{props.question}</span>}
      <button type="button" class="danger" onClick={props.onConfirm}>
        {props.confirm}
      </button>
      <button ref={keep} type="button" onClick={props.onKeep}>
        Keep
      </button>
    </span>
  );
}

/**
 * A button for something that can't be undone: the first press asks, the second does it. With
 * `ask` false it acts on the first press, for when there is nothing to lose.
 */
export function ConfirmButton(props: {
  children: ComponentChildren;
  /** The label of the button that does it. */
  confirm: string;
  onConfirm: () => void;
  ask?: boolean;
  class?: string | undefined;
  disabled?: boolean;
  title?: string | undefined;
  /** The first button's accessible name, when its text alone is ambiguous. */
  label?: string | undefined;
}) {
  const [asking, setAsking] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const was = useRef(asking);
  // Each press takes its own button away, and the focus with it.
  useLayoutEffect(() => {
    if (was.current && !asking) button.current?.focus();
    was.current = asking;
  }, [asking]);
  if (asking)
    return (
      <Confirm
        confirm={props.confirm}
        onConfirm={() => {
          setAsking(false);
          props.onConfirm();
        }}
        onKeep={() => setAsking(false)}
      />
    );
  return (
    <button
      ref={button}
      type="button"
      class={props.class}
      disabled={props.disabled}
      title={props.title}
      aria-label={props.label}
      onClick={() => (props.ask === false ? props.onConfirm() : setAsking(true))}
    >
      {props.children}
    </button>
  );
}
