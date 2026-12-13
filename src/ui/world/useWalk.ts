import { useEffect, useRef, useState } from 'preact/hooks';
import type { WalkResult } from '../../rules/grid-path.ts';
import type { Cell } from '../../rules/grid.ts';

/** Time between steps of a walk: a turn and a step's motion play out (dungeon-view.css). */
const STEP_MS = 260;

/** A walk under way: where to, and the steps taken. */
export interface Walk {
  to: Cell;
  n: number;
}

/** One step of a walk: takes it, tells `onStep`, and gives the walk on, or null once it stops. */
export function advanceWalk(
  walk: Walk,
  step: (to: Cell) => WalkResult,
  onStep: (r: WalkResult) => void,
): Walk | null {
  const r = step(walk.to);
  onStep(r);
  return r.kind === 'moved' ? { to: walk.to, n: walk.n + 1 } : null;
}

/**
 * Walking to a square (game/dungeon/walk.ts, game/cwn/crawl/path.ts), a step at a time so the view
 * keeps up. Any key or press stops it, and so does whatever the step meets; `onStep` hears every
 * step.
 */
export function useWalk(
  step: (to: Cell) => WalkResult,
  onStep: (r: WalkResult) => void = () => {},
) {
  const [walk, setWalk] = useState<Walk | null>(null);
  const latest = useRef({ step, onStep });
  latest.current = { step, onStep };
  useEffect(() => {
    if (!walk) return;
    const stop = () => setWalk(null);
    const timer = setTimeout(
      () => setWalk(advanceWalk(walk, latest.current.step, latest.current.onStep)),
      STEP_MS,
    );
    addEventListener('keydown', stop);
    addEventListener('pointerdown', stop);
    return () => {
      clearTimeout(timer);
      removeEventListener('keydown', stop);
      removeEventListener('pointerdown', stop);
    };
  }, [walk]);
  return {
    walking: walk !== null,
    // After the press that asked for it, so that press doesn't stop it.
    walkTo: (to: Cell) => setTimeout(() => setWalk({ to, n: 0 })),
  };
}
