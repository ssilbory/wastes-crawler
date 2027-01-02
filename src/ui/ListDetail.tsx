import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { paneShape, placeOf, rowColumns, type PaneShape } from '../render/pages.ts';
import { Pager, type PagerHandle } from './Pager.tsx';
import { Pages } from './Pages.tsx';
import './list-detail.css';

interface Row {
  key: string;
  name: string;
  line: string;
}

/**
 * A long list of one-line rows, and beside or under it the picked row in full, cut into pages,
 * with its buttons always in view. One row is always picked: the first, or the next when the
 * picked one goes. In a small box only one of the two shows: a pick opens the row, and "Back to
 * the list" closes it.
 */
export function ListDetail<T extends Row>(props: {
  label: string;
  items: readonly T[];
  text: (item: T) => ComponentChildren;
  actions?: (item: T) => ComponentChildren;
  /** A row's one line, when it has more than words. */
  row?: (item: T) => ComponentChildren;
  /** Said of every row alike, after its text. */
  note?: ComponentChildren;
  empty?: ComponentChildren;
  /**
   * Picks this row and moves focus to it, each time the object changes; with `open`, a small box
   * shows it in full.
   */
  show?: { key: string; open?: boolean } | null | undefined;
}) {
  const { items, show } = props;
  const [pick, setPick] = useState<{ key: string | null; at: number }>({ key: null, at: 0 });
  const [fit, setFit] = useState<{ shape: PaneShape; columns: number }>({
    shape: 'beside',
    columns: 1,
  });
  const [opened, setOpened] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const pane = useRef<HTMLDivElement>(null);
  const pager = useRef<PagerHandle>(null);
  const keys = items.map((i) => i.key);
  const at = placeOf(keys, pick.key, pick.at);
  const picked = items[at];
  const single = fit.shape === 'one';
  const open = single && opened !== null && opened === picked?.key;
  const choose = (key: string) => setPick({ key, at: keys.indexOf(key) });

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => {
      const { clientWidth: w, clientHeight: h } = el;
      if (h === 0) return;
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);
      const shape = paneShape(w, h, rem);
      const columns = rowColumns(shape, w, rem);
      setFit((old) => (old.shape === shape && old.columns === columns ? old : { shape, columns }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!show || !keys.includes(show.key)) return;
    const opens = single && show.open === true;
    setOpened(opens ? show.key : null);
    choose(show.key);
    pager.current?.show(show.key, !opens);
    if (opens) pane.current?.querySelector<HTMLElement>('.pages-box')?.focus();
  }, [show]);
  // Keeps the place current, for when the picked row goes.
  useLayoutEffect(() => {
    const key = picked?.key ?? null;
    if (pick.at !== at || pick.key !== key) setPick({ key, at });
    if (opened !== null && opened !== key) setOpened(null);
  });
  // Opening and closing a row hides what had the focus; a row that went closes itself.
  const was = useRef(open);
  useLayoutEffect(() => {
    if (was.current === open) return;
    was.current = open;
    if (open) pane.current?.querySelector<HTMLElement>('.pages-box')?.focus();
    else if (single && picked) pager.current?.show(picked.key, true);
  });

  // Read before this render is drawn: a button that it removes or disables takes the focus with it.
  const held = pane.current?.contains(document.activeElement) ?? false;
  const inText = document.activeElement?.closest('.pages-text') != null;
  const before = useRef<string | undefined>(undefined);
  useLayoutEffect(() => {
    const same = before.current === picked?.key;
    before.current = picked?.key;
    const on = document.activeElement;
    if (!held || (on && on !== document.body && !on.matches(':disabled'))) return;
    const button = (within: string) =>
      pane.current?.querySelector<HTMLElement>(`${within} button:enabled`);
    const next = same && ((inText && button('.pages-text')) || button('.list-detail-actions'));
    if (next) next.focus();
    else if (open) pane.current?.querySelector<HTMLElement>('.pages-box')?.focus();
    else if (picked) pager.current?.show(picked.key, true);
    else box.current?.querySelector<HTMLElement>('.pager')?.focus();
  });

  const back = (
    <button
      type="button"
      class="secondary"
      aria-label="Back to the list"
      onClick={() => setOpened(null)}
    >
      Back
    </button>
  );
  return (
    <div ref={box} class={`list-detail ${fit.shape}`}>
      <div class="list-detail-list" hidden={open}>
        <Pager
          label={props.label}
          items={items}
          keyOf={(i) => i.key}
          row={props.row ?? ((i) => i.line)}
          filter={(i) => i.line}
          columns={fit.columns}
          selected={picked?.key}
          onSelect={(key) => {
            choose(key);
            if (single) setOpened(key);
          }}
          empty={props.empty}
          handle={pager}
        />
      </div>
      {picked && (
        <div
          ref={pane}
          class="list-detail-pane"
          role="group"
          aria-label={picked.name}
          data-row={picked.key}
          hidden={single && !open}
        >
          <Pages
            label="Details"
            of={picked.key}
            foot={
              (props.actions || single) && (
                <div class="actions list-detail-actions">
                  {props.actions?.(picked)}
                  {single && back}
                </div>
              )
            }
          >
            <h3>{picked.name}</h3>
            {props.text(picked)}
            {props.note && <p class="hint">{props.note}</p>}
          </Pages>
        </div>
      )}
    </div>
  );
}

/** A row's lines of text, a paragraph each, less those with nothing to say. */
export const lines = (text: readonly (string | false | null | undefined)[]) =>
  text.filter(Boolean).map((line, i) => <p key={i}>{line}</p>);
