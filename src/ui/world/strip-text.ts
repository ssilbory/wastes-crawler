import { useLayoutEffect, useRef } from 'preact/hooks';
import { useSettings } from '../settings-store.ts';

/** Full-size text on one line, or on two where a neighbour's conditions make the row that tall. */
const FITS = ['line', 'stack'];
/** How much taller than its smallest text a row may get, in pixels: large text always took this. */
const SLACK = 2;

const shrunk = (li: HTMLElement) =>
  [...li.querySelectorAll('strong, .slot-stats, .conditions')].some(
    (el) => el.scrollWidth > el.clientWidth && el.clientWidth > 0,
  ) || li.scrollWidth > li.clientWidth;

/** Gives each row of cards the largest text that fits it, as `data-fit` (character-portrait.css). */
function fit(list: HTMLElement) {
  const cards = [...list.children] as HTMLElement[];
  for (const li of cards) delete li.dataset.fit;
  // A phone's map and dungeon cards have a line each for the name and numbers already.
  if (list.closest('.exploration-party') && matchMedia('(max-width: 760px)').matches) return;
  const rows = new Map<number, HTMLElement[]>();
  for (const li of cards) rows.set(li.offsetTop, [...(rows.get(li.offsetTop) ?? []), li]);
  for (const row of rows.values()) {
    const height = (row[0]?.offsetHeight ?? 0) + SLACK;
    for (const name of [...FITS, null]) {
      for (const li of row)
        if (name) li.dataset.fit = name;
        else delete li.dataset.fit;
      if (row.every((li) => li.offsetHeight <= height && !shrunk(li))) break;
    }
  }
}

/** Keeps the party strip's large text as large as its cards allow; the ref goes on the list. */
export function useStripText(strip: boolean) {
  const list = useRef<HTMLUListElement>(null);
  const large = useSettings().textSize === 'large';
  useLayoutEffect(() => {
    const el = list.current;
    if (!el || !strip || !large) return;
    fit(el);
    let frame = 0;
    let gone = false;
    // Fitting resizes the list it watches, so it waits for the next frame.
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => fit(el));
    });
    observer.observe(el);
    void document.fonts.ready.then(() => {
      if (!gone) fit(el);
    });
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      for (const li of el.children) delete (li as HTMLElement).dataset.fit;
    };
  });
  return list;
}
