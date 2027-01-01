import type { ComponentChildren } from 'preact';
import { Pages } from './Pages.tsx';
import { PopOut } from './world/PopOut.tsx';
import './panel-fill.css';
import './paged-card.css';

/** A card over the map or the crawl, cut into pages past what fits, its buttons always in view. */
export function PagedCard(props: {
  label: string;
  /** The heading, if it isn't the label. */
  heading?: ComponentChildren;
  /** Without it there is no Close: the card waits for an answer in its `foot`. */
  onClose?: (() => void) | undefined;
  /** What Escape does, where an answer in the `foot` stands for Close. */
  onEscape?: (() => void) | undefined;
  /** Off, the screen under it still hears its own keys (keys.ts). */
  modal?: boolean;
  /** In a row of the crawl's own, under the view, rather than over it. */
  docked?: boolean;
  /** Added to the card's section. */
  class?: string;
  /** A picture beside the pages, which would cut it off. */
  art?: ComponentChildren;
  foot?: ComponentChildren;
  /** A refusal, over the pages. */
  alert?: string | null;
  /** What an action came to, over the pages. */
  note?: string | null;
  /** Stays with a focused control that the text's own changes carry to another page. */
  follow?: boolean;
  children: ComponentChildren;
}) {
  const { label, onClose, modal = true } = props;
  const onEscape = props.onEscape ?? onClose;
  return (
    <PopOut
      label={label}
      modal={modal}
      {...(props.docked && { docked: true })}
      {...(onEscape && { onEscape })}
    >
      <section class={`paged-card ${props.class ?? ''}`.trim()} aria-label={label}>
        <h2>{props.heading ?? label}</h2>
        {props.alert && (
          <p class="error" role="alert">
            {props.alert}
          </p>
        )}
        {props.note !== undefined && (
          <p class="card-note" role="status">
            {props.note}
          </p>
        )}
        {props.art}
        <Pages
          label={`About: ${label}`}
          {...(props.follow && { follow: true })}
          foot={
            <div class={props.foot ? 'actions' : 'card-buttons'}>
              {props.foot}
              {onClose && (
                <button type="button" class="secondary" onClick={onClose}>
                  Close
                </button>
              )}
            </div>
          }
        >
          {props.children}
        </Pages>
      </section>
    </PopOut>
  );
}
