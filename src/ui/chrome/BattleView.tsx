import { isShortcut } from '../keys.ts';
import { play as playSound } from '../sound.ts';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { act, type Action } from '../../game/cwn/combat/actions.ts';
import { advance, autoResolve, autoRound, settle } from '../../game/cwn/combat/ai.ts';
import { answerRoadExit, roadExit } from '../../game/cwn/combat/driving.ts';
import type { Battle } from '../../game/cwn/combat/types.ts';
import { roundDelay } from '../../game/settings.ts';
import { commandsFor, inHand, ordersFor, targets, weaponsOf } from '../../render/cwn-commands.ts';
import { battleEffects } from '../../render/fight-cues.ts';
import { fieldSide, hpOf, type FieldChip } from '../../render/cwn-field.ts';
import { actorsOf, nextActor, whoActs } from '../../render/cwn-turn.ts';
import type { Rng } from '../../rules/rng.ts';
import { data } from '../builder/data.ts';
import { getSettings } from '../settings-store.ts';
import { BattleField } from './BattleField.tsx';
import { cwn } from './data.ts';
import { RoadStrip } from './RoadStrip.tsx';
import { BattleOrders, tabsOf, type OrdersTab } from './BattleOrders.tsx';
import { BattleBar } from './BattleBar.tsx';
import { BattleNote } from './BattleNote.tsx';
import { onPhone, useFightLayout } from './fight-layout.ts';
import { stepFrom } from './PickRow.tsx';
import { TurnRow } from './TurnRow.tsx';
import { useOrdersFocus } from './use-orders-focus.ts';
import { useTurnFlow } from './use-turn-flow.ts';
import { LogWindow } from '../LogWindow.tsx';
import { chromeFightKey } from '../../render/key-help.ts';
import './battle.css';
import './battle-field.css';
import './battle-density.css';
import './battle-phone.css';
import './turn-row.css';
import './road-strip.css';
import './battle-motion.css';

const outcome = (b: Battle) =>
  b.winner === 'party' ? 'Victory.' : b.escaped ? 'The crew gets away.' : 'Defeat.';

/**
 * A Chrome Wastes fight on screen (reworked at Sam's asks, 2026-11-29, after the fantasy fight):
 * the round and End turn up top, the crew to flip through, the field (the road, in a road fight),
 * the acting operator's weapons and numbered orders, and the log, laid out to fit the window
 * (fight-layout.ts). Keys: 1 to 9 and 0 give orders, ↑ and ↓ switch weapon, ← and → flip through
 * the crew, D is Done, and W is Wait. `children` shows once the fight is decided.
 */
export function BattleView(props: {
  title: string;
  underground?: boolean;
  battle: Battle;
  rng: Rng;
  children?: ComponentChildren;
}) {
  const { battle, rng } = props;
  const [picked, setPicked] = useState<string | null>(null);
  const [target, setTarget] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [fx, setFx] = useState(() => battleEffects(battle));
  const [stamp, setStamp] = useState(0);
  const [autoPlaying, setAutoPlaying] = useState(false);
  const [fresh, setFresh] = useState(battle.log.length);
  // The orders' tab, back to Combat whenever someone else acts.
  const [tab, setTab] = useState<{ actor: string | null; tab: OrdersTab }>({
    actor: null,
    tab: 'combat',
  });
  /** The weapon each operator has in hand, kept for the fight: only the player changes it. */
  const [held, setHeld] = useState<Readonly<Record<string, string>>>({});
  const [patient, setPatient] = useState<string | null>(null);
  const layout = useFightLayout();
  const actors = actorsOf(battle);
  const exit = roadExit(battle);
  // No orders while auto-resolve plays the rounds out.
  const live = !battle.winner && !exit && !autoPlaying;
  const flow = useTurnFlow(battle, live, () => endTurn());
  const screen = useOrdersFocus();
  const actorId = whoActs(battle, picked, flow.done);
  const current = live ? battle.combatants.find((c) => c.id === actorId) : undefined;
  const foes = targets(battle);
  const aimed = foes.find((c) => c.id === target) ?? foes[0];
  const commands = current ? commandsFor(battle, current, aimed) : [];
  const weapons = weaponsOf(commands);
  const weapon = inHand(weapons, actorId ? held[actorId] : null);
  const orders = ordersFor(commands, weapon, patient);
  const takeUp = (key: string) => actorId && setHeld({ ...held, [actorId]: key });
  const tabs = current ? tabsOf(battle, current, layout) : [];
  // An order can take its own tab away: the last machine hacked, the last of a spell's Haste.
  const kept = tabs.some((t) => t.key === tab.tab) && tab.actor === actorId;
  const shownTab = kept ? tab.tab : 'combat';
  const road = battle.combatants.some((c) => c.kind === 'vehicle');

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
    if (battle.winner) playSound(battle.winner === 'party' || battle.escaped ? 'win' : 'lose');
  }, [battle, battle.winner]);
  const endNow = () => {
    setMessage(null);
    advance(battle, rng);
    setPicked(null);
    flow.ended();
  };
  const endTurn = () => step(endNow);
  /** After an order or Done: the turn ends if that was the last of it, else on to who acts next. */
  const moveOn = (actor: string, done: readonly string[], end: () => void) => {
    if (flow.follow(done)) end();
    else setPicked(nextActor(battle, actor, done));
  };
  const onAct = (a: Action) => {
    if (flow.guarded()) return;
    step(() => {
      const why = act(battle, rng, a);
      setMessage(why);
      if (why) return flow.hold();
      settle(battle, rng);
      const done = flow.done.filter((id) => id !== a.actor);
      moveOn(a.actor, done, endNow);
    });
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
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keys.current = (e) => {
    const el = e.target as HTMLElement | null;
    if (!live || !isShortcut(e)) return;
    const does = chromeFightKey(e.key);
    if (!does) return;
    // A held key gives one order, and never plays on into the next turn.
    if (e.repeat && ('order' in does || 'turn' in does)) return;
    if ('turn' in does) {
      if (does.turn === 'done') {
        if (!flow.stoppedBy(e)) onDone();
      } else if (flow.over) flow.wait();
      return;
    }
    if ('order' in does) {
      const numbered = shownTab === 'combat' || shownTab === 'move';
      const cmd = numbered ? orders[does.order] : undefined;
      if (cmd && cmd.why === null) onAct(cmd.action);
      return;
    }
    // The tabs and a log in focus use the arrow keys themselves.
    if (el?.closest('[role="tab"], [role="log"]')) return;
    if ('weapon' in does && (shownTab !== 'combat' || weapons.length < 2)) return;
    e.preventDefault();
    if ('flip' in does) {
      setPicked(
        stepFrom(
          actors.map((a) => a.id),
          actorId,
          does.flip,
        ) ?? null,
      );
      return;
    }
    const next = stepFrom(
      weapons.map((w) => w.key),
      weapon,
      does.weapon,
    );
    if (next !== undefined) takeUp(next);
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);

  const able = new Set(actors.map((a) => a.id));
  const foeIds = new Set(foes.map((c) => c.id));
  const field = {
    fx,
    stamp,
    party: fieldSide(battle, 'party', cwn.vehicles),
    enemy: fieldSide(battle, 'enemy', cwn.vehicles),
    actor: current?.id ?? null,
    target: battle.winner ? null : (aimed?.id ?? null),
    canPick: (c: FieldChip) => live && (able.has(c.id) || foeIds.has(c.id)),
    onPick: (c: FieldChip) => (c.side === 'party' ? setPicked(c.id) : setTarget(c.id)),
  };
  const lines = battle.log.map((text, key) => ({ key, text, fresh: key >= fresh }));
  const phone = onPhone(layout);
  // With no orders to give, a phone has room for the log.
  const idle = !current && !exit;
  return (
    <main
      ref={screen}
      class={`battle-screen battle-${layout}${idle ? ' battle-idle' : ''}`}
      onKeyDown={(e) => {
        // Enter held on a button would press it over and over.
        if (e.repeat && e.key === 'Enter') e.preventDefault();
      }}
    >
      <BattleBar
        title={props.title}
        round={battle.round}
        outcome={battle.winner ? outcome(battle) : null}
        live={live}
        onEndTurn={() => flow.guarded() || endTurn()}
        justEnded={flow.justEnded}
        onAuto={auto}
        log={phone && !idle ? lines : null}
        after={props.children}
      />
      {live && (
        <TurnRow actors={actors} flow={flow} picked={actorId} onPick={setPicked} onDone={onDone} />
      )}
      <BattleNote
        message={message}
        lines={lines}
        phone={phone}
        live={live}
        idle={idle}
        over={flow.over}
        ending={flow.ending}
      />
      {road ? (
        <RoadStrip {...field} />
      ) : (
        <BattleField {...field} underground={!!props.underground} />
      )}
      {exit && (
        <section class="sheet battle-exit" aria-label="Leave the fight">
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
      {current && (
        <BattleOrders
          key={current.id}
          battle={battle}
          actor={current}
          target={aimed}
          layout={layout}
          commands={commands}
          weapons={weapons}
          weapon={weapon}
          onWeapon={takeUp}
          orders={orders}
          onPatient={setPatient}
          tabs={tabs}
          tab={shownTab}
          onTab={(t) => setTab({ actor: actorId, tab: t })}
          onTarget={setTarget}
          onAct={onAct}
        />
      )}
      {(!phone || idle) && (
        <LogWindow label="Fight log" lines={lines} newest="bottom" rows={3} fill live={!phone} />
      )}
    </main>
  );
}
