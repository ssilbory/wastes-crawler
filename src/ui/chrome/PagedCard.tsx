import type { ComponentChildren } from 'preact';
import { Pages } from '../Pages.tsx';
import { PopOut } from '../world/PopOut.tsx';
import './paged-card.css';
import './wastes-page.css';

/** A card over the map or the crawl, cut into pages past what fits, its buttons always in view. */
export function PagedCard(props: {
  label: string;
  /** The heading, if it isn't the label. */
  heading?: string;
  /** Without it there is no Close: the card waits for an answer in its `foot`. */
  onClose?: () => void;
  foot?: ComponentChildren;
  /** A refusal, over the pages. */
  alert?: string | null;
  children: ComponentChildren;
}) {
  const { label, onClose } = props;
  return (
    <PopOut label={label} modal {...(onClose && { onEscape: onClose })}>
      <section class="paged-card" aria-label={label}>
        <h2>{props.heading ?? label}</h2>
        {props.alert && (
          <p class="error" role="alert">
            {props.alert}
          </p>
        )}
        <Pages
          label={`About: ${label}`}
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
