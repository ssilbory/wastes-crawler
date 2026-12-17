import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';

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
  // Each press takes its own button away, and the focus with it: to Keep, so a held key is harmless.
  useLayoutEffect(() => {
    if (was.current !== asking) button.current?.focus();
    was.current = asking;
  }, [asking]);
  if (asking)
    return (
      <span class="confirm" role="group" aria-label="Are you sure?">
        <button
          type="button"
          class="danger"
          onClick={() => {
            setAsking(false);
            props.onConfirm();
          }}
        >
          {props.confirm}
        </button>
        <button ref={button} type="button" onClick={() => setAsking(false)}>
          Keep
        </button>
      </span>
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
