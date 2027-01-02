import { useEffect, useState } from 'preact/hooks';
import { act, type Action } from '../../game/cwn/combat/actions.ts';
import { advance, autoResolve, autoRound, settle } from '../../game/cwn/combat/ai.ts';
import { answerRoadExit, roadExit } from '../../game/cwn/combat/driving.ts';
import type { Battle } from '../../game/cwn/combat/types.ts';
import { roundDelay } from '../../game/settings.ts';
import { hpOf } from '../../render/cwn-field.ts';
import { actorsOf, nextActor, whoActs } from '../../render/cwn-turn.ts';
import { battleEffects } from '../../render/fight-cues.ts';
import type { Rng } from '../../rules/rng.ts';
import { data } from '../builder/data.ts';
import { getSettings } from '../settings-store.ts';
import { play as playSound } from '../sound.ts';
import { stepFrom } from '../PickRow.tsx';
import { useTurnFlow } from './use-turn-flow.ts';

/** Someone who tells the foes' turn after it is played, during which no orders are given. */
export interface Teller {
  telling: boolean;
  /** Called with the turn to play. */
  watch: (turn: () => void) => void;
}

const SILENT: Teller = { telling: false, watch: (turn) => turn() };

export const outcome = (b: Battle) =>
  b.winner === 'party' ? 'Victory.' : b.escaped ? 'The crew gets away.' : 'Defeat.';

/**
 * A Chrome fight being played: who acts, whose turn it is, what the last step did, and the steps
 * themselves. The road and the foot screens share it.
 */
export function useFight(battle: Battle, rng: Rng, teller: Teller = SILENT) {
  const [picked, setPicked] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [fx, setFx] = useState(() => battleEffects(battle));
  const [stamp, setStamp] = useState(0);
  const [autoPlaying, setAutoPlaying] = useState(false);
  const [fresh, setFresh] = useState(battle.log.length);
  const actors = actorsOf(battle);
  const exit = roadExit(battle);
  const { telling } = teller;
  // No orders while auto-resolve plays the rounds out.
  const live = !battle.winner && !exit && !autoPlaying && !telling;
  const flow = useTurnFlow(battle, live, () => endTurn());
  const actorId = whoActs(battle, picked, flow.done);
  const current = live ? battle.combatants.find((c) => c.id === actorId) : undefined;

  /** Runs a step of the fight, then shows what it did to everyone's hit points. */
  const step = (run: () => void) => {
    const before = hpOf(battle);
    const eventsFrom = battle.events?.length ?? 0;
    setFresh(battle.log.length);
    run();
    setFx(battleEffects(battle, eventsFrom, new Map(Object.entries(before))));
    setStamp((n) => n + 1);
  };
  // Auto-resolve at the Combat speed setting: all at once, or a round at a time.
  const auto = () => {
    setMessage(null);
    if (roundDelay(data, getSettings()) === 0) step(() => autoResolve(battle, rng));
    else step(() => setAutoPlaying(autoRound(battle, rng)));
  };
  useEffect(() => {
    if (!autoPlaying) return;
    const timer = setTimeout(
      () => step(() => setAutoPlaying(autoRound(battle, rng))),
      roundDelay(data, getSettings()),
    );
    return () => clearTimeout(timer);
  }, [autoPlaying, stamp]);
  useEffect(() => {
    if (battle.winner && !telling)
      playSound(battle.winner === 'party' || battle.escaped ? 'win' : 'lose');
  }, [battle, battle.winner, telling]);
  const endNow = () => {
    setMessage(null);
    teller.watch(() => advance(battle, rng));
    setPicked(null);
    flow.ended();
  };
  const endTurn = () => step(endNow);
  /** After an order or Done: the turn ends if that was the last of it, else on to who acts next. */
  const moveOn = (actor: string, done: readonly string[], end: () => void) => {
    if (flow.follow(done)) end();
    else setPicked(nextActor(battle, actor, done));
  };
  /** Gives an order, and tells whether it was taken. */
  const onAct = (a: Action): boolean => {
    if (flow.guarded()) return false;
    let taken = false;
    step(() => {
      const why = act(battle, rng, a);
      setMessage(why);
      if (why) return flow.hold();
      taken = true;
      settle(battle, rng);
      const done = flow.done.filter((id) => id !== a.actor);
      // Someone else may strike for a gang; whoever is acting goes on.
      moveOn(current?.id ?? a.actor, done, endNow);
    });
    return taken;
  };
  const onDone = () => {
    if (flow.guarded() || flow.parked || !current) return;
    setMessage(null);
    moveOn(current.id, [...flow.done, current.id], endTurn);
  };
  const answerExit = (leave: boolean) =>
    step(() => {
      setMessage(null);
      answerRoadExit(battle, leave);
      if (leave) settle(battle, rng);
      if (battle.endPhase) endNow();
      else flow.hold();
    });

  return {
    actors,
    actorId,
    /** The operator orders go to now, if any can be given. */
    current,
    live,
    exit,
    flow,
    fx,
    stamp,
    message,
    setMessage,
    setPicked,
    lines: battle.log.map((text, key) => ({ key, text, fresh: key >= fresh })),
    auto,
    onAct,
    onDone,
    /** The End turn button. */
    onEndTurn: () => flow.guarded() || endTurn(),
    answerExit,
    /** D and W: a D that stops the turn from ending has done its work. */
    turnKey: (turn: 'done' | 'wait', e: KeyboardEvent) => {
      if (turn === 'wait') return flow.over && flow.wait();
      if (!flow.stoppedBy(e)) onDone();
    },
    /** To the operator before or after the one acting. */
    flip: (by: -1 | 1) =>
      setPicked(
        stepFrom(
          actors.map((a) => a.id),
          actorId,
          by,
        ) ?? null,
      ),
  };
}

export type Fight = ReturnType<typeof useFight>;
