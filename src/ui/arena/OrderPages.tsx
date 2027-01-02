import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { pageCount, pageForKey, pageForSwipe, pageOf, pageSize } from '../../render/pages.ts';
import { useKeys } from '../keys.ts';
import { PageNav } from '../PageNav.tsx';
import { useSwipe } from '../use-swipe.ts';

/** Number keys 1 to 9 for the buttons of a page. */
export const NUMBER_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

/** The number key beside a button, kept out of its accessible name. */
export function KeyHint(props: { index: number }) {
  return (
    <kbd class="key-hint" aria-hidden="true">
      {NUMBER_KEYS[props.index]}
    </kbd>
  );
}

/**
 * Orders or targets as buttons, a page at a time: as many as fit in one or two columns, and never
 * more than the number keys can press. A key presses only what its page shows.
 */
export function OrderPages<T>(props: {
  label: string;
  /** What the buttons are, which sets their least size (orders.css). */
  kind: 'plain' | 'costly' | 'choices' | 'aims' | 'rows';
  items: readonly T[];
  keyOf: (item: T) => string;
  /** One button. */
  button: (item: T, onPage: number) => ComponentChildren;
  onKey: (item: T) => void;
  /** The item whose page shows. */
  at?: string | undefined;
  /** An item to turn to and give the focus, each time the object changes. */
  seek?: { key: string } | null;
  onTurn?: () => void;
  /** Either side of the page buttons. */
  before?: ComponentChildren;
  after?: ComponentChildren;
}) {
  const { items, keyOf, at, seek } = props;
  const root = useRef<HTMLDivElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLSpanElement>(null);
  const foot = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState({ rows: 1, columns: 1, alone: 1 });
  const [first, setFirst] = useState(0);
  const footed = props.before !== undefined || props.after !== undefined;
  const measure = () => {
    if (!root.current || !ruler.current || root.current.clientHeight === 0) return;
    const gap = parseFloat(getComputedStyle(root.current).rowGap) || 0;
    const { offsetWidth: least, offsetHeight: row } = ruler.current;
    const { clientWidth, clientHeight } = root.current;
    const columns = pageSize(clientWidth, least, gap, 2);
    const most = Math.ceil(NUMBER_KEYS.length / columns);
    // Before the page buttons first show, they are taken to be as tall as one button.
    const under = (foot.current?.offsetHeight || row) + gap;
    const rows = pageSize(clientHeight - under, row, gap, most);
    const alone = footed ? rows : pageSize(clientHeight, row, gap, most);
    setRoom((old) =>
      old.rows === rows && old.columns === columns && old.alone === alone
        ? old
        : { rows, columns, alone },
    );
  };
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(measure);
    for (const el of [root.current, ruler.current]) if (el) observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const most = NUMBER_KEYS.length;
  const whole = items.length <= Math.min(most, room.alone * room.columns);
  const rows = whole ? room.alone : room.rows;
  const size = Math.min(most, rows * room.columns);
  const count = pageCount(items.length, size);
  const place = at === undefined ? -1 : items.findIndex((i) => keyOf(i) === at);
  const page = Math.min(pageOf(place >= 0 ? place : first, size), count - 1);
  const shown = items.slice(page * size, page * size + size);

  /** Where the focus goes once a page or a sought item is drawn: a button's place on its page. */
  const focus = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (focus.current === null) return;
    const button = grid.current?.querySelectorAll('button')[focus.current];
    focus.current = null;
    button?.focus({ preventScroll: true });
  });
  const turn = (to: number) => {
    if (to === page) return;
    // A button left behind would keep the focus, or give it to the page.
    if (grid.current?.contains(document.activeElement)) focus.current = 0;
    setFirst(to * size);
    props.onTurn?.();
  };
  useLayoutEffect(() => {
    const to = seek ? items.findIndex((i) => keyOf(i) === seek.key) : -1;
    if (to < 0) return;
    // On this page already, nothing may be drawn anew for the focus to follow.
    if (Math.floor(to / size) === page)
      return grid.current?.querySelectorAll('button')[to % size]?.focus({ preventScroll: true });
    setFirst(to);
    focus.current = to % size;
  }, [seek]);
  const turnBy = (key: string) => () => turn(pageForKey(key, page, count) as number);
  useKeys({
    ...Object.fromEntries(
      NUMBER_KEYS.map((k, i) => {
        const item = shown[i];
        return [k, item && (() => props.onKey(item))];
      }),
    ),
    PageUp: turnBy('PageUp'),
    PageDown: turnBy('PageDown'),
  });
  const swipe = useSwipe((drag) => {
    const to = pageForSwipe(drag, page, count);
    if (to !== null) turn(to);
    return to !== null && count > 1;
  });
  return (
    <div ref={root} class={`order-pages ${props.kind}`} {...swipe}>
      <span ref={ruler} class="order-ruler" aria-hidden="true" />
      <div
        ref={grid}
        class="order-grid"
        role="group"
        aria-label={props.label}
        style={{ '--rows': rows, '--columns': room.columns }}
      >
        {shown.map((item, i) => props.button(item, i))}
      </div>
      <div ref={foot} class="order-foot" hidden={!footed && count === 1}>
        {props.before}
        <PageNav label={props.label} page={page} count={count} onPage={turn} />
        {props.after}
      </div>
    </div>
  );
}
