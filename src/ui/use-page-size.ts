import type { RefObject } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { pageSize } from '../render/pages.ts';

/**
 * How many `.pager-row`s fit the box, measured from the first one shown and kept current as the
 * box or the text size changes. `fixed` skips the measuring, for a box with no height of its own.
 */
export function usePageSize(
  box: RefObject<HTMLElement>,
  opts: { max?: number | undefined; fixed?: number | undefined },
): number {
  const { max, fixed } = opts;
  const [size, setSize] = useState(1);
  const measure = useRef<() => void>(() => undefined);
  measure.current = () => {
    const el = box.current;
    const row = el?.querySelector<HTMLElement>('.pager-row');
    // A hidden box has no height; it is measured again when it shows.
    if (fixed !== undefined || !el || !row || el.clientHeight === 0) return;
    const gap = parseFloat(getComputedStyle(el).rowGap) || 0;
    setSize(pageSize(el.clientHeight, row.offsetHeight, gap, max));
  };
  const watch = useRef<{ observer: ResizeObserver; row: Element | null } | null>(null);
  useEffect(() => {
    const observer = new ResizeObserver(() => measure.current());
    if (box.current) observer.observe(box.current);
    watch.current = { observer, row: null };
    return () => observer.disconnect();
  }, [box]);
  useLayoutEffect(() => measure.current());
  // A text size change alters the row and not the box, so the first row is watched too.
  useEffect(() => {
    const row = box.current?.querySelector('.pager-row') ?? null;
    const w = watch.current;
    if (!w || w.row === row) return;
    if (w.row) w.observer.unobserve(w.row);
    if (row) w.observer.observe(row);
    w.row = row;
  });
  return fixed ?? size;
}
