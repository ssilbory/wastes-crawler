import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { useMedia } from '../media.ts';
import { movesMap, onNewInput } from './new-input.ts';
import type { Trip } from './trip.ts';

const RELEASES = ['pointerup', 'pointercancel', 'keyup'] as const;

/**
 * The trip the map is playing back. Any press or wheel ends it, as do turning the map and asking
 * for reduced motion. The listeners sit on the window's capture phase for the screen's whole life,
 * so the press that starts a trip has always passed them already.
 *
 * `arrivals` rises each time the map should bring the party's stop into view: when a trip is over,
 * unless the player moved the map or picked a hex on it.
 */
export function useTrip(westUp: boolean) {
  const reduced = useMedia('(prefers-reduced-motion: reduce)');
  const [trip, setTrip] = useState<Trip | null>(null);
  const [arrivals, setArrivals] = useState(0);
  const playing = useRef(false);
  // A press that ended a trip may be giving the next order, so its scroll waits for the release.
  const owed = useRef(false);
  const show = useCallback((next: Trip | null) => {
    playing.current = next !== null;
    setTrip(next);
  }, []);
  const end = useCallback(() => {
    owed.current = false;
    show(null);
  }, []);
  const arrive = useCallback(() => {
    end();
    setArrivals((n) => n + 1);
  }, []);
  useLayoutEffect(end, [westUp]);
  useLayoutEffect(() => {
    if (playing.current) arrive();
  }, [reduced]);
  useEffect(() => {
    let frame = 0;
    const release = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (owed.current) arrive();
      });
    };
    const ignore = onNewInput((e) => {
      const own = movesMap(e);
      if (own) owed.current = false;
      if (!playing.current) return;
      show(null);
      owed.current = !own;
      if (e.type === 'click' || e.type === 'wheel') release();
    });
    for (const kind of RELEASES) addEventListener(kind, release, true);
    // A key let go in another window sends no keyup.
    const forget = () => (owed.current = false);
    addEventListener('blur', forget);
    return () => {
      ignore();
      cancelAnimationFrame(frame);
      for (const kind of RELEASES) removeEventListener(kind, release, true);
      removeEventListener('blur', forget);
    };
  }, []);
  const play = (next: Trip | null) => {
    if (next && reduced) return arrive();
    if (next) owed.current = false;
    show(next);
  };
  return { trip, play, end, arrive, arrivals };
}
