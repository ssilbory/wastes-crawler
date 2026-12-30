import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  columnCount,
  pageForKey,
  pageForSwipe,
  pageScrolledTo,
  samePlace,
} from '../render/pages.ts';
import { PageNav } from './PageNav.tsx';
import { TYPING, useSwipe } from './use-swipe.ts';
import './pages.css';

/**
 * Text cut into pages that fit the space there is, turned with Prev and Next, a swipe, or PageUp,
 * PageDown, Home, and End. The text is laid in columns as wide as the box, one shown at a time, so
 * all of it stays on the page for a screen reader or the browser's own search. `foot` shares the
 * row with the page buttons. The parent needs a height limit: a grid row, or a flex column.
 */
export function Pages(props: {
  label: string;
  foot?: ComponentChildren;
  /** What the text is about: a change goes back to the first page. */
  of?: string | undefined;
  /** Stays with a focused control that the text's own changes carry to another page. */
  follow?: boolean;
  children: ComponentChildren;
}) {
  const box = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState({ page: 0, count: 1, step: 0 });
  /** Whether the reader has just turned the page, which `follow` must not undo. */
  const turned = useRef(false);
  const turn = (page: number) => {
    // A control in the text would keep the focus while out of sight on the page left behind.
    if (page !== at.page && text.current?.contains(document.activeElement))
      box.current?.focus({ preventScroll: true });
    turned.current = true;
    setAt((old) => ({ ...old, page }));
  };
  /** The page a focused control in the text is on. */
  const focused = (step: number): number | null => {
    const el = document.activeElement;
    if (!box.current || !text.current?.contains(el)) return null;
    const { left } = (el as Element).getBoundingClientRect();
    return Math.floor(
      (left - box.current.getBoundingClientRect().left + box.current.scrollLeft) / step,
    );
  };

  const measure = () => {
    if (!box.current || !text.current) return;
    // Read as laid out: a popup that is still growing in would give a smaller rectangle.
    const step = parseFloat(getComputedStyle(box.current).width);
    const gap = parseFloat(getComputedStyle(text.current).columnGap);
    if (!step) return;
    const count = columnCount(text.current.scrollWidth, step - gap, gap);
    const on = props.follow && !turned.current ? focused(step) : null;
    turned.current = false;
    setAt((old) => {
      const page = on ?? samePlace(old.page, old.count, count);
      return old.count === count && old.step === step && old.page === page
        ? old
        : { page, count, step };
    });
  };
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(measure);
    // The ruler changes with the font and the text size, which can recut the pages on their own.
    for (const el of [box.current, ruler.current]) if (el) observer.observe(el);
    // A form in the text can change its own length without this component drawing again.
    const changes = new MutationObserver(measure);
    if (text.current)
      changes.observe(text.current, {
        attributes: true,
        characterData: true,
        childList: true,
        subtree: true,
      });
    return () => {
      observer.disconnect();
      changes.disconnect();
    };
  }, []);
  useLayoutEffect(() => setAt((old) => (old.page === 0 ? old : { ...old, page: 0 })), [props.of]);
  useLayoutEffect(() => {
    if (box.current) box.current.scrollLeft = at.page * at.step;
  }, [at]);

  /** The browser scrolls the box to show a focused control or a found word: turn there instead. */
  const onScroll = () => {
    const el = box.current;
    if (!el) return;
    const to = pageScrolledTo(el.scrollLeft - at.page * at.step, at.step, at.page, at.count);
    el.scrollLeft = to * at.step;
    if (to === at.page) return;
    // As in turn(), but a control that scrolled itself into sight keeps the focus.
    if ((focused(at.step) ?? to) !== to) el.focus({ preventScroll: true });
    turned.current = true;
    setAt((old) => ({ ...old, page: to }));
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.defaultPrevented || (e.target as HTMLElement).closest(TYPING)) return;
    const to = pageForKey(e.key, at.page, at.count);
    if (to === null) return;
    e.preventDefault();
    turn(to);
  };
  const swipe = useSwipe((drag) => {
    const to = pageForSwipe(drag, at.page, at.count);
    if (to !== null) turn(to);
    return to !== null;
  });
  return (
    <div class="pages" onKeyDown={onKeyDown} {...swipe}>
      <div
        ref={box}
        class="pages-box"
        data-scrolls="pages"
        role="group"
        aria-label={props.label}
        tabIndex={0}
        onScroll={onScroll}
      >
        <span ref={ruler} class="pages-ruler" aria-hidden="true" />
        <div ref={text} class="pages-text">
          {props.children}
        </div>
        {/* Room at the end, so the last page can stand as square in the box as the others. */}
        <span
          class="pages-end"
          aria-hidden="true"
          style={{ left: `${Math.max(0, at.count * at.step - 1)}px` }}
        />
      </div>
      <div class="pages-foot">
        <PageNav label={props.label} page={at.page} count={at.count} onPage={turn} />
        {props.foot}
      </div>
    </div>
  );
}
