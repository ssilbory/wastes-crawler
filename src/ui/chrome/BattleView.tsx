import { isShortcut } from '../keys.ts';
import { play as playSound } from '../sound.ts';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { act, type Action } from '../../game/cwn/combat/actions.ts';
import { advance, autoResolve, autoRound, settle } from '../../game/cwn/combat/ai.ts';
import { answerRoadExit, roadExit } from '../../game/cwn/combat/driving.ts';
import type { Battle } from '../../game/cwn/combat/types.ts';
import { roundDelay } from '../../game/settings.ts';
import { commandsFor, ORDER_KEYS } from '../../render/cwn-commands.ts';
import { floats, type Float } from '../../render/fight-fx.ts';
import {
  actorsOf,
  fieldSide,
  hpChanges,
  hpOf,
  nextActor,
  whoActs,
  type FieldChip,
} from '../../render/cwn-field.ts';
import type { Rng } from '../../rules/rng.ts';
import { data } from '../builder/data.ts';
import { getSettings } from '../settings-store.ts';
import { BattleField } from './BattleField.tsx';
import { cwn } from './data.ts';
import { RoadStrip } from './RoadStrip.tsx';
import { BattleOrders, targets, type OrdersTab } from './BattleOrders.tsx';
import { KeyHelp } from '../world/KeyHelp.tsx';
import { CHROME_FIGHT_KEYS } from '../../render/key-help.ts';

/** The fight's log, newest at the bottom and kept in view; the last action's lines stand out. */
function FightLog(props: { log: readonly string[]; fresh: number }) {
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const el = list.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [props.log.length]);
  return (
    <section class="sheet battle-log" aria-label="Fight log">
      <h2>Log</h2>
      <ol ref={list}>
        {props.log.map((line, i) => (
          <li key={i} class={i >= props.fresh ? 'fresh' : undefined}>
            {line}
          </li>
        ))}
      </ol>
    </section>
  );
}

const outcome = (b: Battle) =>
  b.winner === 'party' ? 'Victory.' : b.escaped ? 'The crew gets away.' : 'Defeat.';

/**
 * A Chrome Wastes fight on screen (reworked at Sam's asks, 2026-11-29, after the fantasy fight):
 * the round and End turn up top, the crew to flip through, the field (the road, in a road fight),
 * the acting operator's numbered orders across the width, and the log under them. Keys: 1 to 9
 * and 0 give orders, ← and → flip through the crew. `children` shows once the fight is decided.
 */
export function BattleView(props: {
  title: string;
  battle: Battle;
  rng: Rng;
  children?: ComponentChildren;
}) {
  const { battle, rng } = props;
  const [picked, setPicked] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [changes, setChanges] = useState<Record<string, number>>({});
  const [fx, setFx] = useState<ReadonlyMap<string, Float[]>>(new Map());
  const [stamp, setStamp] = useState(0);
  const [autoPlaying, setAutoPlaying] = useState(false);
  const [fresh, setFresh] = useState(battle.log.length);
  // The orders' tab, back to Combat whenever someone else acts.
  const [tab, setTab] = useState<{ actor: string | null; tab: OrdersTab }>({
    actor: null,
    tab: 'combat',
  });
  const actors = actorsOf(battle);
  const exit = roadExit(battle);
  const actorId = whoActs(battle, picked);
  // No orders while auto-resolve plays the rounds out.
  const live = !battle.winner && !exit && !autoPlaying;
  const current = live ? battle.combatants.find((c) => c.id === actorId) : undefined;
  const foes = targets(battle);
  const aimed = foes.find((c) => c.id === target) ?? foes[0];
  const commands = current ? commandsFor(battle, current, aimed) : [];
  const shownTab = tab.actor === actorId ? tab.tab : 'combat';
  const road = battle.combatants.some((c) => c.kind === 'vehicle');

  /** Runs a step of the fight, then shows what it did to everyone's hit points. */
  const step = (run: () => void) => {
    const before = hpOf(battle);
    const eventsFrom = battle.events?.length ?? 0;
    setFresh(battle.log.length);
    run();
    setChanges(hpChanges(before, battle));
    setFx(floats(battle, eventsFrom, new Map(Object.entries(before))));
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
    if (battle.winner) playSound(battle.winner === 'party' || battle.escaped ? 'win' : 'lose');
  }, [battle, battle.winner]);
  const onAct = (a: Action) =>
    step(() => {
      const why = act(battle, rng, a);
      setMessage(why);
      if (why) return;
      settle(battle, rng);
      // A Main action spent: on to the next of the crew with one left.
      if (current?.mainUsed) setPicked(nextActor(battle, current.id) ?? current.id);
    });
  const answerExit = (leave: boolean) =>
    step(() => {
      setMessage(null);
      answerRoadExit(battle, leave);
      if (leave) settle(battle, rng);
      if (battle.endPhase) {
        advance(battle, rng);
        setPicked(null);
      }
    });
  const flip = (by: number) => {
    const at = actors.findIndex((a) => a.id === actorId);
    const next = actors[(at + by + actors.length) % actors.length];
    if (next) setPicked(next.id);
  };
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keys.current = (e) => {
    const el = e.target as HTMLElement | null;
    if (!live || !isShortcut(e)) return;
    // The tabs use the arrow keys themselves.
    if (el?.getAttribute('role') === 'tab') return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      flip(e.key === 'ArrowLeft' ? -1 : 1);
      return;
    }
    // The number keys give the Combat tab's orders.
    const cmd = shownTab === 'combat' ? commands[ORDER_KEYS.indexOf(e.key)] : undefined;
    if (cmd && cmd.why === null) onAct(cmd.action);
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);

  const able = new Set(actors.map((a) => a.id));
  const foeIds = new Set(foes.map((c) => c.id));
  const field = {
    party: fieldSide(battle, 'party', cwn.vehicles),
    enemy: fieldSide(battle, 'enemy', cwn.vehicles),
    actor: current?.id ?? null,
    target: battle.winner ? null : (aimed?.id ?? null),
    canPick: (c: FieldChip) => live && (able.has(c.id) || foeIds.has(c.id)),
    onPick: (c: FieldChip) => (c.side === 'party' ? setPicked(c.id) : setTarget(c.id)),
  };
  return (
    <div class="builder chrome-list battle-screen">
      <main>
        <div class="battle-bar">
          <h1>
            {props.title}, round {battle.round}
          </h1>
          {battle.winner && <p role="status">{outcome(battle)}</p>}
          {live && (
            <div class="actions">
              <button
                type="button"
                onClick={() =>
                  step(() => {
                    setMessage(null);
                    advance(battle, rng);
                    setPicked(null);
                  })
                }
              >
                End turn
              </button>
              <button type="button" onClick={auto}>
                Auto-resolve
              </button>
              <KeyHelp rows={CHROME_FIGHT_KEYS} />
            </div>
          )}
          {battle.winner && <div class="actions">{props.children}</div>}
        </div>
        {exit && (
          <section class="sheet" aria-label="Leave the fight">
            <p>No enemy vehicles remain. Anyone on foot stays behind if {exit.name} leaves.</p>
            <div class="actions">
              <button type="button" onClick={() => answerExit(true)}>
                Drive away
              </button>
              <button type="button" onClick={() => answerExit(false)}>
                Fight on
              </button>
            </div>
          </section>
        )}
        {live && (
          <div class="turn-row">
            <button
              type="button"
              class="secondary"
              aria-label="Previous operator"
              onClick={() => flip(-1)}
            >
              ◀
            </button>
            <div class="actions choice-toggle acting" role="group" aria-label="Acting">
              {actors.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={a.id === actorId}
                  onClick={() => setPicked(a.id)}
                >
                  {a.name}
                  <span
                    class="acting-pips"
                    title={`Main ${a.main ? 'ready' : 'spent'}, Move ${a.move ? 'ready' : 'spent'}`}
                  >
                    <span class={a.main ? 'pip-on' : 'pip-off'}>Main</span>
                    <span class={a.move ? 'pip-on' : 'pip-off'}>Move</span>
                  </span>
                </button>
              ))}
            </div>
            <button
              type="button"
              class="secondary"
              aria-label="Next operator"
              onClick={() => flip(1)}
            >
              ▶
            </button>
            <span class="hint turn-keys">Keys: 1–9, 0 orders · ← → crew</span>
          </div>
        )}
        <div class="battle-field">
          {road ? (
            <RoadStrip {...field} changes={changes} stamp={stamp} />
          ) : (
            <BattleField {...field} floats={fx} batchKey={stamp} />
          )}
        </div>
        {current && (
          <BattleOrders
            key={current.id}
            battle={battle}
            actor={current}
            target={aimed}
            commands={commands}
            tab={shownTab}
            onTab={(t) => setTab({ actor: actorId, tab: t })}
            onTarget={setTarget}
            onAct={onAct}
          />
        )}
        {message && (
          <p class="error" role="alert">
            {message}
          </p>
        )}
        <FightLog log={battle.log} fresh={fresh} />
      </main>
    </div>
  );
}
