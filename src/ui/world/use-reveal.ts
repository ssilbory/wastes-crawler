import type { RefObject } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { distanceAt } from '../../render/map-course.ts';
import { revealScroll, type MapBounds, type ScrollBox } from '../../render/map-zoom.ts';
import { onNewInput } from './new-input.ts';

const SCROLL_MS = 300;

/** A mark to bring into view each time `turn` rises. */
export interface Reveal {
  turn: number;
  /** Stops a scroll under way, as when a new trip sets off. */
  held: boolean;
  mark: MapBounds;
  /** What to put in the middle of the frame, as a fraction of the map each way. */
  centre: { x: number; y: number };
}

export const boxOf = (el: HTMLElement): ScrollBox => ({
  left: el.scrollLeft,
  top: el.scrollTop,
  width: el.clientWidth,
  height: el.clientHeight,
  scrollWidth: el.scrollWidth,
  scrollHeight: el.scrollHeight,
});

/** What lies over a map's box: its zoom buttons and the message about the last trip. */
function coversOf(el: HTMLElement): MapBounds[] {
  const box = el.getBoundingClientRect();
  const over = el.parentElement?.querySelectorAll('.zoom-controls, .exploration-feedback') ?? [];
  return [...over].map((part) => {
    const r = part.getBoundingClientRect();
    const [left, top] = [box.left + el.clientLeft, box.top + el.clientTop];
    return { x0: r.left - left, x1: r.right - left, y0: r.top - top, y1: r.bottom - top };
  });
}

/**
 * Scrolls a zoomed map's own box to a mark outside it or under what lies over it. Any input stops
 * the scroll where it is, and reduced motion jumps. Nothing scrolls for the turn the map opened on.
 * `onDone` hears of a scroll that ran its course.
 */
export function useReveal(
  scroller: RefObject<HTMLElement>,
  reveal: Reveal | null | undefined,
  zoomed: boolean,
  onDone: () => void,
) {
  const { turn = 0, held = false } = reveal ?? {};
  const seen = useRef(turn);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !reveal || held || turn <= seen.current) return;
    seen.current = turn;
    const from = boxOf(el);
    const to = zoomed ? revealScroll(from, reveal.mark, reveal.centre, coversOf(el)) : null;
    if (!to) return;
    const move = (share: number) => {
      el.scrollLeft = from.left + (to.left - from.left) * share;
      el.scrollTop = from.top + (to.top - from.top) * share;
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      move(1);
      onDone();
      return;
    }
    let start: number | undefined;
    let id = requestAnimationFrame(function tick(time) {
      start ??= time;
      const t = Math.min(1, (time - start) / SCROLL_MS);
      move(distanceAt(t));
      if (t < 1) id = requestAnimationFrame(tick);
      else {
        ignore();
        onDone();
      }
    });
    const ignore = onNewInput((e) => {
      // A pressed click can trail the very press that ended the trip.
      if (e.type !== 'click' || (e as MouseEvent).detail === 0) stop();
    });
    const stop = () => {
      cancelAnimationFrame(id);
      ignore();
    };
    return stop;
  }, [turn, held]);
}
