import type { ComponentChildren } from 'preact';
import { useRef } from 'preact/hooks';
import { Pages } from '../Pages.tsx';
import '../panel-fill.css';

/** A window's panel: its heading, why something was refused, and the rest cut into pages. */
export function PanelPages(props: {
  label: string;
  /** The heading, if it isn't the label. */
  heading?: ComponentChildren;
  message?: string | null;
  children: ComponentChildren;
}) {
  return (
    <section class="panel panel-pages" aria-label={props.label}>
      <h3>{props.heading ?? props.label}</h3>
      {props.message && (
        <p class="bump" role="alert">
          {props.message}
        </p>
      )}
      <Pages label={`About: ${props.label}`} follow>
        {props.children}
      </Pages>
    </section>
  );
}

/** What a click is on: the row in full and the button's words, less the sums that change in place. */
function pressed(panel: HTMLElement, target: EventTarget | null): string {
  const on = (target as Element).closest('button, [role="option"]');
  const row = panel.querySelector('.list-detail-pane')?.getAttribute('aria-label');
  return `${row}: ${on?.textContent?.replace(/\d+/g, '')}`;
}

/** A window's panel that holds a list, with the picked row in full beside it (ListDetail.tsx). */
export function PanelList(props: {
  label: string;
  /** Said beside the heading. */
  head?: ComponentChildren;
  message?: string | null;
  children: ComponentChildren;
}) {
  const first = useRef('');
  return (
    <section
      class="panel panel-pages panel-list"
      aria-label={props.label}
      onClickCapture={(e) => {
        const now = pressed(e.currentTarget, e.target);
        // A double click's second click (detail 2) never presses what the first one put there.
        if (e.detail > 1 && now !== first.current) e.stopPropagation();
        else first.current = now;
      }}
    >
      <h3>
        {props.label} {props.head}
      </h3>
      {props.message && (
        <p class="bump" role="alert">
          {props.message}
        </p>
      )}
      {props.children}
    </section>
  );
}
