import type { ComponentChildren } from 'preact';
import { useDoubleClickGuard } from '../double-click.ts';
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

/** A window's panel that holds a list, with the picked row in full beside it (ListDetail.tsx). */
export function PanelList(props: {
  label: string;
  /** Said beside the heading. */
  head?: ComponentChildren;
  message?: string | null;
  children: ComponentChildren;
}) {
  const guard = useDoubleClickGuard();
  return (
    <section class="panel panel-pages panel-list" aria-label={props.label} onClickCapture={guard}>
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
