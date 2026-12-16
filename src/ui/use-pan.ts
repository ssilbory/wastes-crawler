import type { RefObject } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { dragScroll } from '../render/map-zoom.ts';

/**
 * Drags a scrolling box with the mouse (Sam's ask), while `on`; a drag clicks nothing under it.
 * Touch already scrolls the box natively. The box takes `handlers`.
 */
export function usePan(scroller: RefObject<HTMLElement>, on: boolean) {
  const drag = useRef<{ id: number; x: number; y: number; left: number; top: number }>(null);
  const [panning, setPanning] = useState(false);
  // Set when a drag ends, so the click the release makes is dropped.
  const dragged = useRef(false);
  const onPointerDown = (e: PointerEvent) => {
    const el = scroller.current;
    dragged.current = false;
    if (!on || !el || e.button !== 0 || e.pointerType === 'touch') return;
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      left: el.scrollLeft,
      top: el.scrollTop,
    };
  };
  const onPointerMove = (e: PointerEvent) => {
    const el = scroller.current;
    const d = drag.current;
    if (!el || !d || e.pointerId !== d.id) return;
    const to = dragScroll(d, { x: e.clientX, y: e.clientY }, panning);
    if (!to) return;
    if (!panning) {
      setPanning(true);
      el.setPointerCapture(e.pointerId);
    }
    el.scrollLeft = to.left;
    el.scrollTop = to.top;
  };
  const endDrag = () => {
    dragged.current = panning;
    drag.current = null;
    setPanning(false);
  };
  const onClickCapture = (e: MouseEvent) => {
    if (!dragged.current) return;
    dragged.current = false;
    e.stopPropagation();
    e.preventDefault();
  };
  return {
    panning,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
      onClickCapture,
    },
  };
}
