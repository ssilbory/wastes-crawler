import { useCallback, useEffect, useLayoutEffect, useState } from 'preact/hooks';
import { useMedia } from '../media.ts';
import type { Trip } from './trip.ts';

const INPUT = ['pointerdown', 'keydown', 'click'] as const;

/**
 * The trip the map is playing back. Any press ends it, as do turning the map and asking for reduced
 * motion. The listeners sit on the window's capture phase for the screen's whole life, so the
 * press that starts a trip has always passed them already.
 */
export function useTrip(westUp: boolean) {
  const reduced = useMedia('(prefers-reduced-motion: reduce)');
  const [trip, setTrip] = useState<Trip | null>(null);
  const end = useCallback(() => setTrip(null), []);
  useLayoutEffect(end, [westUp, reduced]);
  useEffect(() => {
    const onInput = (e: Event) => {
      // A key still held from the order that set off is no new input.
      if (!(e instanceof KeyboardEvent && e.repeat)) end();
    };
    for (const kind of INPUT) addEventListener(kind, onInput, true);
    return () => {
      for (const kind of INPUT) removeEventListener(kind, onInput, true);
    };
  }, []);
  const play = (next: Trip | null) => setTrip(reduced ? null : next);
  return { trip, play, end };
}
