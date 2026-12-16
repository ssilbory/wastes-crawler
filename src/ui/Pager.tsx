import type { ComponentChildren, RefObject } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { pageCount, pageForKey, pageOf } from '../render/pages.ts';
import { PageNav } from './PageNav.tsx';
import { usePageSize } from './use-page-size.ts';
import './pages.css';

export interface PagerHandle {
  /** Turns to the page that holds an item, and moves focus to its row if asked. */
  show(key: string, focus?: boolean): void;
}

/**
 * A long list shown a page at a time: as many one-line rows as fit its box, with Prev and Next.
 * The rows are one Tab stop; the arrow keys move within the page, and PageUp, PageDown, Home, and
 * End turn it. With `onSelect`, a row is picked by a click, Enter, or Space. A list of more than
 * two pages gets a filter box if `filter` says what to search. Number keys are the screen's to
 * handle; `onPage` is the row's place on the page, for their hints.
 */
export function Pager<T>(props: {
  label: string;
  items: readonly T[];
  keyOf: (item: T) => string;
  /** One line; what doesn't fit is cut off, and shows in full on hover. */
  row: (item: T, onPage: number) => ComponentChildren;
  selected?: string | null | undefined;
  onSelect?: ((key: string) => void) | undefined;
  filter?: ((item: T) => string) | undefined;
  /** The most rows on a page: 9 or 10 where number keys pick them. */
  maxRows?: number | undefined;
  /** A set number of rows, for a host with no height of its own to fill. */
  rows?: number | undefined;
  empty?: ComponentChildren;
  handle?: RefObject<PagerHandle> | undefined;
}) {
  const { label, items, keyOf, selected, onSelect, filter, handle } = props;
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  /** The page shown is the one holding item `at`, so a new page size keeps it in view. */
  const [view, setView] = useState<{ at: number; stop: string | null }>({ at: 0, stop: null });
  const wantFocus = useRef(false);
  const size = usePageSize(list, { max: props.maxRows, fixed: props.rows });

  const needle = text.trim().toLowerCase();
  const found =
    filter && needle ? items.filter((i) => filter(i).toLowerCase().includes(needle)) : items;
  const count = pageCount(found.length, size);
  const page = Math.min(pageOf(view.at, size), count - 1);
  const first = page * size;
  const shown = found.slice(first, first + size);
  const keys = shown.map(keyOf);
  const stop = [view.stop, selected].find((k) => k && keys.includes(k)) ?? keys[0];

  const rowsOf = () => [...(list.current?.querySelectorAll<HTMLElement>('.pager-row') ?? [])];
  const focused = () => rowsOf().indexOf(document.activeElement as HTMLElement);
  // Read before this render is drawn: a focused row that it removes takes the focus with it.
  const held = focused();
  useLayoutEffect(() => {
    const rows = rowsOf();
    const stranded = count === 1 && document.activeElement?.closest('.page-nav.single');
    if (wantFocus.current) {
      wantFocus.current = false;
      rows[keys.indexOf(stop ?? '')]?.focus();
    } else if ((held >= 0 && focused() < 0) || (stranded && root.current?.contains(stranded))) {
      (
        rows[Math.min(Math.max(held, 0), rows.length - 1)] ??
        search.current ??
        root.current
      )?.focus();
    }
  });

  const go = (at: number, focus: boolean) => {
    const item = found[at];
    wantFocus.current = focus;
    setView({ at, stop: item === undefined ? null : keyOf(item) });
  };
  const show = (key: string, focus = false) => {
    const at = items.findIndex((i) => keyOf(i) === key);
    if (at < 0) return;
    setText('');
    wantFocus.current = focus;
    setView({ at, stop: key });
  };
  useLayoutEffect(() => {
    if (handle) handle.current = { show };
  });

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const on = focused();
    const move = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (on >= 0 && move) {
      go(Math.max(first, Math.min(first + shown.length - 1, first + on + move)), true);
    } else if (on >= 0 && onSelect && (e.key === 'Enter' || e.key === ' ')) {
      onSelect(keys[on] as string);
    } else {
      const to = pageForKey(e.key, page, count);
      // Home and End belong to the text in the filter box.
      if (to === null || (e.target === search.current && !e.key.startsWith('Page'))) return;
      const place = e.key === 'Home' ? 0 : e.key === 'End' ? size : on;
      go(Math.min(to * size + Math.max(0, place), found.length - 1), on >= 0);
    }
    e.preventDefault();
  };

  return (
    <div ref={root} class="pager" tabIndex={-1} onKeyDown={onKeyDown}>
      {filter && (needle !== '' || pageCount(items.length, size) > 2) && (
        <label class="pager-filter">
          Filter{' '}
          <input
            ref={search}
            type="search"
            value={text}
            onInput={(e) => {
              setText(e.currentTarget.value);
              setView({ at: 0, stop: null });
            }}
          />
        </label>
      )}
      <ul
        ref={list}
        class={props.rows === undefined ? 'pager-rows' : 'pager-rows fixed'}
        style={{ '--pager-rows': props.rows }}
        role={onSelect ? 'listbox' : 'list'}
        aria-label={label}
      >
        {shown.map((item, i) => {
          const key = keys[i] as string;
          return (
            <li
              key={key}
              ref={(el) => {
                if (el) el.title = el.textContent;
              }}
              class="pager-row"
              role={onSelect ? 'option' : 'listitem'}
              aria-selected={onSelect && key === selected}
              aria-setsize={found.length}
              aria-posinset={first + i + 1}
              tabIndex={key === stop ? 0 : -1}
              onClick={() => {
                go(first + i, true);
                onSelect?.(key);
              }}
            >
              {props.row(item, i)}
            </li>
          );
        })}
      </ul>
      {found.length === 0 && <p class="pager-empty">{needle ? 'Nothing matches.' : props.empty}</p>}
      <PageNav
        label={label}
        page={page}
        count={count}
        onPage={(to) => setView({ at: to * size, stop: null })}
      />
    </div>
  );
}
