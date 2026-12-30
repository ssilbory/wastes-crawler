import { useEffect, useRef, useState } from 'preact/hooks';
import type { Battle } from '../../game/cwn/combat/types.ts';
import { turnEnd } from '../../render/cwn-turn.ts';
import { data } from '../builder/data.ts';

/** What the player has said about one round's turn. The next round starts a new one. */
interface Flow {
  round: number;
  /** The operators they pressed Done for. */
  done: readonly string[];
  /** Wait pressed: the turn doesn't end by itself. */
  waited: boolean;
  /** They did something else: it doesn't until the next order or Done. */
  held: boolean;
  /** Counts the orders, each of which starts the wait again. */
  beat: number;
}

export type TurnFlow = ReturnType<typeof useTurnFlow>;

const newFlow = (round: number): Flow => ({ round, done: [], waited: false, held: false, beat: 0 });

/** Whatever the player does while the turn waits to end. */
const INPUTS = [
  'pointerdown',
  'pointerup',
  'pointercancel',
  'click',
  'keydown',
  'change',
  'wheel',
] as const;

/** Whether an input is a press of the Wait button, which has to stay there for it. */
function pressesWait(e: Event): boolean {
  // A touch reports the element it began on, wherever it lifts.
  const at = e.type === 'pointerup' ? under(e as PointerEvent) : (e.target as Element | null);
  return (
    e.type !== 'pointercancel' &&
    at?.closest?.('.turn-wait') != null &&
    (!(e instanceof KeyboardEvent) || e.key === 'Enter' || e.key === ' ')
  );
}

const under = (e: PointerEvent) => document.elementFromPoint(e.clientX, e.clientY);

/**
 * The crew's turn, ending by itself once every operator has finished (src/render/cwn-turn.ts): at
 * once after an order that leaves nothing to do, else after a wait that anything the player does
 * stops. `end` ends it as End turn does; `live` says orders can be given.
 */
export function useTurnFlow(battle: Battle, live: boolean, end: () => void) {
  const { turnEndDelay, turnGuard } = data.content.settingsDefaults;
  const [kept, setKept] = useState(() => newFlow(battle.round));
  const flow = kept.round === battle.round ? kept : newFlow(battle.round);
  // On the latest state: one key press can both stop the wait and press Wait.
  const change = (to: Partial<Flow>) =>
    setKept((now) => ({ ...(now.round === flow.round ? now : flow), ...to }));
  const over = live && turnEnd(battle, flow.done) !== 'open';
  const ending = over && !flow.waited && !flow.held;

  const latest = useRef({ end, change });
  latest.current = { end, change };
  const stopper = useRef<Event | null>(null);
  useEffect(() => {
    if (!ending) return;
    const hold = () => latest.current.change({ held: true });
    const timer = setTimeout(() => {
      if (document.querySelector('[role="dialog"]')) hold();
      else latest.current.end();
    }, turnEndDelay);
    const onInput = (e: Event) => {
      if (e instanceof KeyboardEvent && e.repeat) return;
      clearTimeout(timer);
      stopper.current = e;
      if (!pressesWait(e)) hold();
    };
    for (const type of INPUTS) addEventListener(type, onInput, { capture: true, passive: true });
    return () => {
      clearTimeout(timer);
      for (const type of INPUTS) removeEventListener(type, onInput, { capture: true });
    };
  }, [ending, flow.round, flow.beat]);

  const endedAt = useRef(-Infinity);
  const [guards, setGuards] = useState({ up: false, count: 0 });
  useEffect(() => {
    if (!guards.up) return;
    const timer = setTimeout(() => setGuards({ ...guards, up: false }), turnGuard);
    return () => clearTimeout(timer);
  }, [guards.count]);

  return {
    done: flow.done,
    /** Every operator has finished. */
    over,
    /** The turn is about to end by itself. */
    ending,
    /** Everyone has finished, and only End turn ends it: Wait was pressed. */
    parked: over && flow.waited,
    /** Whether this input is what stopped the turn from ending, and so has done its work. */
    stoppedBy: (e: Event) => stopper.current === e,
    /** The turn has only just ended, so a press may have been meant for it. */
    justEnded: guards.up,
    guarded: () => performance.now() - endedAt.current < turnGuard,
    ended: () => {
      endedAt.current = performance.now();
      setGuards(({ count }) => ({ up: true, count: count + 1 }));
    },
    /** After an order or Done: starts the wait again, and tells whether to end the turn now. */
    follow: (done: readonly string[]): boolean => {
      change({ done, held: false, beat: flow.beat + 1 });
      return !flow.waited && turnEnd(battle, done) === 'now';
    },
    hold: () => change({ held: true }),
    wait: () => change({ waited: true }),
  };
}
