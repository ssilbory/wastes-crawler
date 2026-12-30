import type { RefObject } from 'preact';
import { useLayoutEffect } from 'preact/hooks';

/**
 * Keeps the control in hand clear of what a phone pins over the town's page: the bar at the top
 * and the last answer at the foot (town-bar.css). Both change height as they are used.
 */
export function usePinnedEdges(
  page: RefObject<HTMLElement>,
  bar: RefObject<HTMLElement>,
  answer: RefObject<HTMLElement>,
): void {
  useLayoutEffect(() => {
    const [box, top, foot] = [page.current, bar.current, answer.current];
    if (!box || !top || !foot) return;
    const pinned = (el: HTMLElement) =>
      getComputedStyle(el).position === 'sticky' ? el.offsetHeight : 0;
    const measure = () => {
      box.style.scrollPaddingBlock = `${pinned(top)}px ${pinned(foot)}px`;
      const el = document.activeElement;
      // The answer can come up over the very button that asked for it.
      if (pinned(foot) && box.contains(el) && !top.contains(el))
        el?.scrollIntoView({ block: 'nearest' });
    };
    const observer = new ResizeObserver(measure);
    for (const el of [top, foot]) observer.observe(el);
    return () => observer.disconnect();
  }, [page, bar, answer]);
}
