import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { columnCount, pageForKey, pageScrolledTo, samePlace } from '../render/pages.ts';
import { PageNav } from './PageNav.tsx';
import './pages.css';

/** Controls that use the page keys themselves. */
const TYPING = 'input, select, textarea';

/**
 * Text cut into pages that fit the space there is, turned with Prev and Next or PageUp, PageDown,
 * Home, and End. The text is laid in columns as wide as the box, one shown at a time, so all of it
 * stays on the page for a screen reader or the browser's own search. `foot` shares the row with
 * the page buttons. The parent needs a height limit: a grid row, or a flex column.
 */
export function Pages(props: {
  label: string;
  foot?: ComponentChildren;
  children: ComponentChildren;
}) {
  const box = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const ruler = useRef<HTMLSpanElement>(null);
  const [at, setAt] = useState({ page: 0, count: 1, step: 0 });
  const turn = (page: number) => setAt((old) => ({ ...old, page }));

  const measure = () => {
    if (!box.current || !text.current) return;
    // Read as laid out: a popup that is still growing in would give a smaller rectangle.
    const step = parseFloat(getComputedStyle(box.current).width);
    const gap = parseFloat(getComputedStyle(text.current).columnGap);
    if (!step) return;
    const count = columnCount(text.current.scrollWidth, step - gap, gap);
    setAt((old) =>
      old.count === count && old.step === step
        ? old
        : { page: samePlace(old.page, old.count, count), count, step },
    );
  };
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(measure);
    // The ruler changes with the font and the text size, which can recut the pages on their own.
    for (const el of [box.current, ruler.current]) if (el) observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (box.current) box.current.scrollLeft = at.page * at.step;
  }, [at]);

  /** The browser scrolls the box to show a focused control or a found word: turn there instead. */
  const onScroll = () => {
    const el = box.current;
    if (!el) return;
    const to = pageScrolledTo(el.scrollLeft - at.page * at.step, at.step, at.page, at.count);
    el.scrollLeft = to * at.step;
    if (to !== at.page) turn(to);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.defaultPrevented || (e.target as HTMLElement).closest(TYPING)) return;
    const to = pageForKey(e.key, at.page, at.count);
    if (to === null) return;
    e.preventDefault();
    // A control in the text would keep the focus while out of sight on the page left behind.
    if (to !== at.page && text.current?.contains(document.activeElement))
      box.current?.focus({ preventScroll: true });
    turn(to);
  };
  return (
    <div class="pages" onKeyDown={onKeyDown}>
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
