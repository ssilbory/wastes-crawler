import { useEffect, useRef } from 'preact/hooks';
import type { Action } from '../../../game/cwn/combat/actions.ts';
import type { Battle, Combatant } from '../../../game/cwn/combat/types.ts';
import type { Hand } from '../../../render/foot/foot-hands.ts';
import { rowForKey } from '../../../render/foot/foot-list.ts';
import { reasonText, type Picked } from '../../../render/foot/foot-orders.ts';
import { nextAim } from '../../../render/foot/foot-pick.ts';
import { footFightKey } from '../../../render/key-help.ts';
import { isShortcut } from '../../keys.ts';
import { stepFrom } from '../../PickRow.tsx';
import type { useFight } from '../use-fight.ts';

/** The keys of a fight on foot (render/key-help.ts), for whoever acts now. */
export function useFootKeys(props: {
  battle: Battle;
  fight: ReturnType<typeof useFight>;
  picked: Picked;
  aimed: Combatant | undefined;
  hands: readonly Hand[];
  hand: number;
  pick: (to: Picked) => void;
  onAct: (a: Action) => void;
  /** Takes a weapon in hand. */
  takeUp: (key: string) => void;
  openMore: () => void;
}): void {
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keys.current = (e) => {
    const { battle, fight, picked, aimed, hands, hand, pick, onAct } = props;
    const { current, live, setMessage } = fight;
    if (!live || !current || !isShortcut(e)) return;
    const does = footFightKey(e.key);
    if (!does) return;
    // A held key gives one order, and never plays on into the next turn.
    if (e.repeat && !('flip' in does || 'weapon' in does)) return;
    if ('turn' in does) return void fight.turnKey(does.turn, e);
    if ('order' in does) {
      const row = rowForKey(battle, current, picked, aimed, hand, does.order);
      if (row && row.why === null) onAct(row.action);
      else
        setMessage(row?.why ? `${row.name}: ${reasonText(row.why)}` : 'No order on that key now.');
      return;
    }
    // A log in focus uses the arrow keys itself.
    if (!('target' in does || 'more' in does)) {
      if ((e.target as HTMLElement | null)?.closest('[role="log"]')) return;
    }
    if ('weapon' in does && hands.length < 2) return;
    e.preventDefault();
    if ('more' in does) return props.openMore();
    if ('target' in does) {
      const id = nextAim(battle, picked, aimed);
      return id === undefined ? undefined : pick({ kind: 'foe', id });
    }
    if ('flip' in does) return fight.flip(does.flip);
    const to = stepFrom(
      hands.map((h) => h.key),
      hands[hand]?.key ?? null,
      does.weapon,
    );
    if (to !== undefined) props.takeUp(to);
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);
}
