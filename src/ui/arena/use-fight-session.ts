import { useEffect, useRef, useState } from 'preact/hooks';
import type { DefaultPreset } from '../../data/schemas/index.ts';
import { holdTurn, takeTurn, type BattleResult } from '../../game/combat/battle.ts';
import { commandsFor, isLegal } from '../../game/combat/commands.ts';
import type { Action, Battle, Combatant } from '../../game/combat/types.ts';
import { roundDelay } from '../../game/settings.ts';
import { sideView } from '../../render/arena-view.ts';
import { oddsChance, oddsText } from '../../render/fight-odds.ts';
import { ordersOf } from '../../render/fight-orders.ts';
import { fightTargets, targetAt, type FightTarget } from '../../render/fight-targets.ts';
import { data } from '../builder/data.ts';
import { getSettings } from '../settings-store.ts';
import { play } from '../sound.ts';
import {
  autoResolve,
  batch,
  nextCommand,
  presetAction,
  type Changes,
  type Presets,
} from './fight.ts';
import type { Note } from './Slot.tsx';

interface Session {
  battle: Battle;
  actor: Combatant | null;
  changes: Changes;
  result: BattleResult | null;
  /** One more for each order given: a fighter can act twice running. */
  turn: number;
}

export interface FightOptions {
  createBattle: () => Battle;
  presets: DefaultPreset[];
  onPreset?: (index: number, preset: DefaultPreset) => void;
  /** The XP a win earns, added to the end of the log once the party wins. */
  xp?: Promise<string> | undefined;
}

function begin(battle: Battle): Session {
  let actor: Combatant | null = null;
  const { changes, result } = batch(battle, () => (actor = nextCommand(battle)));
  return { battle, actor, changes: { ...changes, logFrom: 0 }, result, turn: 0 };
}

/**
 * A party fight between the player's orders: whose turn it is, the order and target picked, and
 * auto-resolve. The battle is created once; PC `pc-N` uses `presets[N]` as its default action.
 */
export function useFightSession(options: FightOptions) {
  const [session, setSession] = useState<Session>(() => begin(options.createBattle()));
  const [selected, setSelected] = useState<string | null>(null);
  const [aim, setAim] = useState<string | null>(null);
  /** The choice a touch on the field asked to see in the list, for one that needs no aiming. */
  const [sought, setSought] = useState<Action | null>(null);
  const [presets, setPresets] = useState<Record<string, DefaultPreset>>(() =>
    Object.fromEntries(options.presets.map((preset, i) => [`pc-${i}`, preset])),
  );
  const last = useRef(new Map<string, Action>());
  const p: Presets = { preset: (id) => presets[id] ?? 'auto', last: last.current };
  const { battle: b, actor, changes, result } = session;

  const run = (fn: (actor: Combatant | null) => Combatant | null) => {
    let next: Combatant | null = null;
    const out = batch(b, () => (next = fn(actor)));
    setAim(null);
    setSelected(null);
    setSought(null);
    setSession({ battle: b, actor: next, turn: session.turn + 1, ...out });
  };
  const command = (a: Combatant, action: Action) => {
    // Holding moves the turn later in the round instead of playing it (Holding).
    if (action.kind === 'hold') holdTurn(b, a, action.after);
    else {
      last.current.set(a.id, action);
      takeTurn(b, a, () => action);
    }
    return nextCommand(b);
  };
  const tend = (step: () => void) =>
    run(() => {
      step();
      return null;
    });
  const choose = (action: Action) => run((a) => (a ? command(a, action) : null));
  const useDefault = () => run((a) => (a ? command(a, presetAction(b, a, p)) : null));
  const defaultsForRound = () =>
    run((a) => {
      const round = b.round;
      let next = a;
      while (next && b.round === round) next = command(next, presetAction(b, next, p));
      return next;
    });
  // Auto-resolve plays out at the speed in the settings: all at once, or a round at a time.
  const [autoPlaying, setAutoPlaying] = useState(false);
  const [xpLine, setXpLine] = useState<string | null>(null);
  // Clear the previous exchange even when the next order waits for a target or a timer.
  const select = (key: string | null) => {
    setAim(null);
    setSelected(key);
    setSought(null);
    setSession({ ...session, changes: { logFrom: changes.logFrom, ids: new Set() } });
  };
  const auto = () => {
    if (roundDelay(data, getSettings()) > 0) {
      select(null);
      setAutoPlaying(true);
      return;
    }
    run(() => {
      autoResolve(b, p);
      return null;
    });
  };
  useEffect(() => {
    if (!autoPlaying || b.outcome) return;
    const timer = setTimeout(defaultsForRound, roundDelay(data, getSettings()));
    return () => clearTimeout(timer);
  }, [autoPlaying, session, presets]);
  useEffect(() => {
    if (result) play(result.outcome === 'party' || result.battle.escaped ? 'win' : 'lose');
    if (result?.outcome !== 'party' || !options.xp) return;
    // The line lands only while this fight is on screen; a failed simulation just leaves it off.
    let live = true;
    options.xp
      .then((line) => {
        if (live) setXpLine(line);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [result]);

  const orders = actor && !result ? ordersOf(b, actor, commandsFor(b, actor)) : [];
  const current = orders.find((o) => o.key === selected)?.command ?? null;
  const far = sideView(b, 'enemy');
  const near = sideView(b, 'party');
  const targets = current ? fightTargets(current, far, near) : [];
  const preview = targets.find((t) => t.key === aim);
  const highlighted = new Set(preview?.fighters.map((f) => f.slot.id));
  const targetIds = new Set(
    targets.length
      ? targets.flatMap((t) => t.fighters.map((f) => f.slot.id))
      : current?.choices.flatMap((c) => (c.targetId ? [c.targetId] : [])),
  );
  const inspect = (target: FightTarget | null) => setAim(target?.key ?? null);
  const confirm = () => {
    if (!actor || !preview) return;
    // Recheck the exact action. A lost target must never transfer to another fighter.
    if (!isLegal(b, actor, preview.choice.action)) return select(null);
    choose(preview.choice.action);
  };
  const noteOf = (action: Action): Note | null => {
    const chance = actor && oddsChance(b, actor, action);
    const text = actor && oddsText(b, actor, action);
    return chance && text ? { chance, text } : null;
  };
  const notes = new Map(
    current?.choices.flatMap((c) => {
      const note = c.targetId ? noteOf(c.action) : null;
      return c.targetId && note ? [[c.targetId, note] as const] : [];
    }),
  );
  const pickTarget = (id: string, small: boolean) => {
    if (targets.length) {
      if (highlighted.has(id)) return;
      const match = targetAt(targets, preview, id);
      if (match) inspect(match);
      return;
    }
    const ch = current?.choices.find((c) => c.targetId === id);
    if (ch && small) setSought(ch.action);
    else if (ch) choose(ch.action);
  };
  const setPreset = (preset: DefaultPreset) => {
    if (!actor) return;
    setPresets({ ...presets, [actor.id]: preset });
    // A companion under Mind Call (1.5.4) keeps its preset for this fight only.
    if (actor.kind === 'pc') options.onPreset?.(Number(actor.id.slice('pc-'.length)), preset);
  };
  return {
    ...{ battle: b, actor, changes, result, turn: session.turn, far, near, orders, current },
    ...{ targets, preview, highlighted, targetIds, notes, noteOf, sought },
    ...{ select, inspect, confirm, choose, pickTarget, useDefault, defaultsForRound, auto, tend },
    preset: actor ? p.preset(actor.id) : 'auto',
    setPreset,
    log: [...(b.log ?? []), ...(xpLine ? [xpLine] : [])],
  };
}

export type FightSession = ReturnType<typeof useFightSession>;
