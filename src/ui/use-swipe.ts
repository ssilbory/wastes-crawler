import { useRef } from 'preact/hooks';
import type { Drag } from '../render/pages.ts';

/** Controls that use the page keys and sideways drags themselves. */
export const TYPING =
  'input:not([type="checkbox"], [type="radio"], [type="button"]), select, textarea';
const HOLDS_DRAGS = `${TYPING}, [data-scrolls="log"], [data-scrolls="map"]`;

/** Touch handlers that tell each finished drag to `onDrag`, whose yes keeps it from being a tap. */
export function useSwipe(onDrag: (drag: Drag) => boolean) {
  const start = useRef<{ x: number; y: number; fingers: number; held: boolean } | null>(null);
  return {
    onTouchStart: (e: TouchEvent) => {
      const { clientX: x, clientY: y } = e.touches[0] as Touch;
      const held = (e.target as Element).closest(HOLDS_DRAGS) !== null;
      start.current ??= { x, y, fingers: 0, held };
      start.current.fingers = Math.max(start.current.fingers, e.touches.length);
    },
    onTouchEnd: (e: TouchEvent) => {
      const from = start.current;
      const last = e.changedTouches[0];
      if (!from || !last || e.touches.length > 0) return;
      start.current = null;
      const drag = {
        dx: last.clientX - from.x,
        dy: last.clientY - from.y,
        fingers: from.fingers,
        held: from.held,
      };
      if (!e.defaultPrevented && onDrag(drag) && e.cancelable) e.preventDefault();
    },
    onTouchCancel: () => {
      start.current = null;
    },
  };
}
