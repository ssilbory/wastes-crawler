import type { ComponentChildren, RefObject } from 'preact';
import { useCallback, useRef } from 'preact/hooks';
import { useDialog } from './dialog.ts';
import './popup.css';

/**
 * Every popup. A `card` sits over its positioned parent only, dims it, and has no title bar: it
 * waits for an answer. A `screen` covers the window with a title, Close, and a footer; Close,
 * Escape, or (unless `dimCloses` is off) a press that begins and ends on the dim around it closes
 * it. Either takes focus on opening, keeps Tab inside, and gives focus back on closing.
 */
export function Popup(props: {
  size: 'card' | 'screen';
  label: string;
  /** The bar's heading, on a `screen`. */
  title?: ComponentChildren;
  /** Without it there is no Close, and Escape does nothing. */
  onClose?: (() => void) | undefined;
  /** A card that holds the screen's keys too (keys.ts); a `screen` always does. */
  modal?: boolean | undefined;
  docked?: boolean | undefined;
  /** Where focus goes back to on closing; whatever had focus, if not given. */
  returnTo?: HTMLElement | null | undefined;
  footer?: ComponentChildren;
  /** Off for a `screen` holding picks that a stray press on the dim would lose. */
  dimCloses?: boolean | undefined;
  /** Added to a `screen`'s sheet. */
  class?: string | undefined;
  children: ComponentChildren;
}) {
  const box = useRef<HTMLElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  /** Whether the press began on the dim, so a drag out of the sheet doesn't close it. */
  const pressedOutside = useRef(false);
  const onClose = useRef(props.onClose);
  onClose.current = props.onClose;
  // One function for life: useDialog moves the focus again whenever it gets a new one.
  const onEscape = useCallback(() => onClose.current?.(), []);
  useDialog({
    box,
    focus: close,
    returnTo: props.returnTo,
    onEscape,
    trap: true,
    openerInView: true,
  });
  const footer = props.footer && <div class="popup-foot">{props.footer}</div>;

  if (props.size === 'card')
    return (
      <div class={props.docked ? 'pop-out encounter-dock' : 'pop-out'}>
        <div
          ref={box as RefObject<HTMLDivElement>}
          class="pop-out-card"
          role="dialog"
          aria-label={props.label}
          aria-modal={props.modal ? 'true' : undefined}
          tabIndex={-1}
        >
          {props.children}
          {footer}
        </div>
      </div>
    );
  return (
    <div
      class="sheet-dialog-backdrop"
      onMouseDown={(e) => (pressedOutside.current = e.target === e.currentTarget)}
      onClick={(e) => {
        const outside = pressedOutside.current && e.target === e.currentTarget;
        if (outside && props.dimCloses !== false) props.onClose?.();
      }}
    >
      <section
        ref={box}
        class={`sheet-dialog panel paged ${props.class ?? ''}`.trim()}
        role="dialog"
        aria-modal="true"
        aria-label={props.label}
        tabIndex={props.onClose ? undefined : -1}
      >
        <div class="sheet-dialog-bar">
          {props.title && <h2>{props.title}</h2>}
          {props.onClose && (
            <button type="button" ref={close} onClick={props.onClose}>
              Close
            </button>
          )}
        </div>
        <div class="popup-body">{props.children}</div>
        {footer}
      </section>
    </div>
  );
}
