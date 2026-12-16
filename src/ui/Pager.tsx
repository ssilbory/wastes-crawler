import type { ComponentChildren, RefObject } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { pageCount, pageForKey, pageForSwipe, pageOf, placeOf } from '../render/pages.ts';
import { PageNav } from './PageNav.tsx';
import { usePageSize } from './use-page-size.ts';
import { useSwipe } from './use-swipe.ts';
import './pages.css';

export interface PagerHandle {
  /** Turns to the page that holds an item, and moves focus to its row if asked. */
  show(key: string, focus?: boolean): void;
}

/**
 * A long list shown a page at a time: as many one-line rows as fit its box, with Prev and Next,
 * or a swipe on a touch screen. The rows are one Tab stop; the arrow keys move within the page, and
 * PageUp, PageDown, Home, and End turn it. With `onSelect`, a row is picked by a click, Enter, or Space. A list of more than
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
  /** Columns of rows, read across, for a wide, low box. */
  columns?: number | undefined;
  empty?: ComponentChildren;
  handle?: RefObject<PagerHandle> | undefined;
}) {
  const { label, items, keyOf, selected, onSelect, filter, handle } = props;
  const root = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  /**
   * The page shown is the one holding item `key`, last seen at `at`, so it stays in view when the
   * page size changes or items come and go before it. `stop` is the row the player is on.
   */
  const [view, setView] = useState<{ at: number; key: string | null; stop: string | null }>({
    at: 0,
    key: null,
    stop: null,
  });
  const wantFocus = useRef(false);
  const columns = props.columns ?? 1;
  const size = usePageSize(list, { max: props.maxRows, fixed: props.rows }) * columns;

  const needle = text.trim().toLowerCase();
  const found =
    filter && needle ? items.filter((i) => filter(i).toLowerCase().includes(needle)) : items;
  const count = pageCount(found.length, size);
  const order = found.map(keyOf);
  const at = placeOf(order, view.key, view.at);
  const page = pageOf(at, size);
  const first = page * size;
  const shown = found.slice(first, first + size);
  const keys = order.slice(first, first + size);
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

  const keyAt = (i: number) => order[i] ?? null;
  const go = (to: number, focus: boolean) => {
    wantFocus.current = focus;
    setView({ at: to, key: keyAt(to), stop: keyAt(to) });
  };
  /** Follows the middle row, so one item more or less before the page doesn't turn it. */
  const turn = (to: number) => {
    const middle = Math.floor((to * size + Math.min(to * size + size, order.length) - 1) / 2);
    setView({ at: middle, key: keyAt(middle), stop: null });
  };
  const show = (key: string, focus = false) => {
    const to = items.findIndex((i) => keyOf(i) === key);
    if (to < 0) return;
    setText('');
    wantFocus.current = focus;
    setView({ at: to, key, stop: key });
  };
  useLayoutEffect(() => {
    if (handle) handle.current = { show };
    // Keeps the place current, for when the item it follows goes.
    if (view.at !== at || view.key !== keyAt(at)) setView({ ...view, at, key: keyAt(at) });
  });
  // Only a new pick turns the page: the player may have turned away from the old one.
  useLayoutEffect(() => {
    const to = selected ? order.indexOf(selected) : -1;
    if (to >= 0) go(to, pageOf(to, size) !== page && focused() >= 0);
  }, [selected]);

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
      if (on < 0) turn(to);
      else go(Math.min(to * size + place, found.length - 1), true);
    }
    e.preventDefault();
  };

  const swipe = useSwipe((drag) => {
    const to = pageForSwipe(drag, page, count);
    if (to !== null && to !== page) turn(to);
    return to !== null;
  });

  return (
    <div ref={root} class="pager" tabIndex={-1} onKeyDown={onKeyDown} {...swipe}>
      {filter && (needle !== '' || pageCount(items.length, size) > 2) && (
        <label class="pager-filter">
          <span>Filter</span>
          <input
            ref={search}
            type="search"
            placeholder="Filter"
            value={text}
            onInput={(e) => {
              setText(e.currentTarget.value);
              setView({ at: 0, key: null, stop: null });
            }}
          />
        </label>
      )}
      <ul
        ref={list}
        class={props.rows === undefined ? 'pager-rows' : 'pager-rows fixed'}
        style={{ '--pager-rows': props.rows, '--pager-columns': columns }}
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
      <PageNav label={label} page={page} count={count} onPage={turn} />
    </div>
  );
}
