import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  fitZoom,
  FINE_ZOOMS,
  refocus,
  stepZoom,
  stillAt,
  viewCentre,
  ZOOMS,
  type MapBounds,
  type ScrollBox,
} from '../../render/map-zoom.ts';
import { usePan } from '../use-pan.ts';
import { boxOf, useReveal, type Reveal } from './use-reveal.ts';

/**
 * A map that zooms (src/render/map-zoom.ts): −, +, and Fit buttons in its corner, and Ctrl with
 * the wheel (or a trackpad pinch) about the pointer. Zoomed in, the map scrolls in its frame; at
 * Fit it is drawn as before, whole. Each step aims at `focus`, such as the party, until the player
 * moves the map.
 * With `start`, it opens as close in as shows all of that box, centred on it. With `pan`, a zoomed
 * map drags with the mouse; a drag picks no hex. Touch already scrolls it natively. With `reveal`, a
 * zoomed map scrolls to that mark when asked, if it is out of view.
 */
export function ZoomFrame(props: {
  /** The class the scrolling box takes, as the map's frame had before. */
  class: string;
  /** Where steps aim until the player moves the map, as fractions of it; the middle if none. */
  focus?: { x: number; y: number } | null;
  /** What to show on opening, such as the hexes the party knows; the whole map if none. */
  start?: MapBounds | null;
  /** The map's own size, for its shape when zoomed; needed with `start`. */
  size?: { width: number; height: number };
  /** Drag to scroll when zoomed; off where a drag means something else, as painting in the editor. */
  pan?: boolean;
  finerZoom?: boolean;
  reveal?: Reveal | null;
  controls?: ComponentChildren;
  overlay?: ComponentChildren;
  children: ComponentChildren;
}) {
  const [zoom, setZoom] = useState(1);
  const levels = props.finerZoom ? FINE_ZOOMS : ZOOMS;
  const scroller = useRef<HTMLDivElement>(null);
  const pending = useRef<{
    before: ScrollBox;
    focus: { x: number; y: number };
    centre: boolean;
    aimed: boolean;
  }>(null);
  // Where the last step or reveal left the map: while still there, a step aims at `focus`.
  const held = useRef<{ left: number; top: number }>(null);
  const { panning, handlers } = usePan(scroller, Boolean(props.pan) && zoom > 1);
  const hold = () => {
    const el = scroller.current;
    held.current = el && props.focus ? { left: el.scrollLeft, top: el.scrollTop } : null;
  };
  useReveal(scroller, props.reveal, zoom > 1, hold);
  const zoomTo = (next: number, at?: { x: number; y: number }, centre = at === undefined) => {
    const el = scroller.current;
    if (!el || next === zoom) return;
    const before = boxOf(el);
    const still = held.current !== null && stillAt(held.current, before);
    const opening = at !== undefined && centre;
    const aimed = centre && Boolean(props.focus) && (opening || zoom === 1 || still);
    const focus = at ?? (aimed && props.focus ? props.focus : viewCentre(before));
    pending.current = { before, focus, centre, aimed };
    setZoom(next);
  };
  // Once the map has its new size, scroll so the focus is where it should be.
  useLayoutEffect(() => {
    const el = scroller.current;
    const p = pending.current;
    if (!el || !p) return;
    pending.current = null;
    const { left, top } = refocus(p.before, boxOf(el), p.focus, p.centre);
    el.scrollLeft = left;
    el.scrollTop = top;
    if (p.aimed) hold();
    else held.current = null;
  }, [zoom]);
  // On opening, close in on `start`: only then, so the player's own zoom is theirs after.
  useLayoutEffect(() => {
    const el = scroller.current;
    const { start, size } = props;
    if (!el || !start || !size) return;
    const next = fitZoom(start, { width: el.clientWidth, height: el.clientHeight }, size, levels);
    zoomTo(next, { x: (start.x0 + start.x1) / 2, y: (start.y0 + start.y1) / 2 }, true);
  }, []);
  const onWheel = (e: WheelEvent) => {
    const el = scroller.current;
    if (!e.ctrlKey || !el) return;
    e.preventDefault();
    const r = el.getBoundingClientRect();
    zoomTo(stepZoom(zoom, e.deltaY < 0 ? 1 : -1, levels), {
      x: (el.scrollLeft + e.clientX - r.left) / el.scrollWidth,
      y: (el.scrollTop + e.clientY - r.top) / el.scrollHeight,
    });
  };
  const max = levels.at(-1);
  return (
    <div class="zoom-frame">
      <div
        ref={scroller}
        data-scrolls={zoom === 1 ? undefined : 'map'}
        class={`${props.class} zoom-scroll ${zoom === 1 ? 'fit' : 'zoomed'}${props.pan ? ' pannable' : ''}${panning ? ' panning' : ''}`}
        onWheel={onWheel}
        {...handlers}
      >
        <div class="zoom-content" style={zoom === 1 ? undefined : { width: `${zoom * 100}%` }}>
          {props.children}
        </div>
      </div>
      {props.overlay}
      <div class="zoom-controls" role="group" aria-label="Zoom">
        <button
          type="button"
          aria-label="Zoom out"
          disabled={zoom === 1}
          onClick={() => zoomTo(stepZoom(zoom, -1, levels))}
        >
          −
        </button>
        <span class="zoom-level" aria-live="polite">
          {zoom}×
        </span>
        <button
          type="button"
          aria-label="Zoom in"
          disabled={zoom === max}
          onClick={() => zoomTo(stepZoom(zoom, 1, levels))}
        >
          +
        </button>
        <button type="button" disabled={zoom === 1} onClick={() => zoomTo(1)}>
          Fit
        </button>
        {props.controls}
      </div>
    </div>
  );
}
