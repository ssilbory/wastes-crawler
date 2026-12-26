import { useEffect, useRef, useState } from 'preact/hooks';
import type { Battle } from '../../../game/cwn/combat/types.ts';
import { roundDelay } from '../../../game/settings.ts';
import { beatsOf, snapshot, type Beat, type Before } from '../../../render/foot/beats.ts';
import { data } from '../../builder/data.ts';
import { getSettings } from '../../settings-store.ts';
import type { Teller } from '../use-fight.ts';

/** A turn being told: its attacks, everyone before it, and how far it has got. */
export interface Telling {
  beats: readonly Beat[];
  before: Before;
  at: number;
  /** The round it was played in. */
  round: number;
}

/** Where a telling starts: everyone then, and the battle's next event. */
interface Start {
  before: Before;
  from: number;
}

interface Replay extends Teller {
  told: Telling | null;
  /** Gives an order, whose attack leads the telling of a turn it ends, and returns that attack. */
  giving: (give: () => boolean) => { taken: boolean; own: Beat | null };
}

/** How long each attack shows, in waits of the Combat speed setting. */
const WAITS = 2;
const beatTime = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 0
    : roundDelay(data, getSettings()) * WAITS;

const MODIFIERS = ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'];

/**
 * Tells the foes' turn one attack at a time once it has been played (Sam's call, 2026-12-26). Any
 * press or key skips the rest and does nothing else. `ended` runs when it's over.
 */
export function useReplay(battle: Battle, ended: () => void): Replay {
  const [told, setTold] = useState<Telling | null>(null);
  /** Where the order being given began, for a turn it ends to be told from. */
  const order = useRef<Start | null>(null);
  const startNow = (): Start => ({ before: snapshot(battle), from: battle.events?.length ?? 0 });
  const after = useRef(ended);
  after.current = ended;
  const stop = () => {
    setTold(null);
    after.current();
  };
  const telling = told !== null;
  useEffect(() => {
    if (!told) return;
    const timer = setTimeout(() => {
      if (told.at + 1 >= told.beats.length) stop();
      else setTold({ ...told, at: told.at + 1 });
    }, beatTime());
    return () => clearTimeout(timer);
  }, [told]);
  useEffect(() => {
    if (!telling) return;
    const skip = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (MODIFIERS.includes(e.key) || e.ctrlKey || e.metaKey || e.altKey) return;
        // The key that ended the turn may still be down.
        if (e.repeat) return e.preventDefault();
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      stop();
    };
    // Nor does the press move focus.
    const still = (e: Event) => e.preventDefault();
    addEventListener('mousedown', still, { capture: true });
    addEventListener('click', skip, { capture: true });
    addEventListener('keydown', skip, { capture: true });
    return () => {
      removeEventListener('mousedown', still, { capture: true });
      removeEventListener('click', skip, { capture: true });
      removeEventListener('keydown', skip, { capture: true });
    };
  }, [telling]);
  return {
    told,
    telling,
    watch: (turn) => {
      const now = startNow();
      const { before, from } = order.current ?? now;
      const { round } = battle;
      turn();
      if (beatsOf(battle, now.from, now.before).length === 0 || beatTime() === 0) return;
      setTold({ beats: beatsOf(battle, from, before), before, at: 0, round });
    },
    giving: (give) => {
      const { before, from } = (order.current = startNow());
      const taken = give();
      order.current = null;
      const own = beatsOf(battle, from, before).find((x) => x.side === 'party');
      return { taken, own: own ?? null };
    },
  };
}
