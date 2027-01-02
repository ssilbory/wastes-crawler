import { isShortcut } from '../keys.ts';
import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Battle } from '../../game/cwn/combat/types.ts';
import { commandsFor, inHand, ordersFor, targets, weaponsOf } from '../../render/cwn-commands.ts';
import { fieldSide, type FieldChip } from '../../render/cwn-field.ts';
import type { Rng } from '../../rules/rng.ts';
import { BattleField } from './BattleField.tsx';
import { cwn } from './data.ts';
import { RoadStrip } from './RoadStrip.tsx';
import { BattleOrders, tabsOf, type OrdersTab } from './BattleOrders.tsx';
import { BattleBar } from './BattleBar.tsx';
import { BattleNote } from './BattleNote.tsx';
import { onPhone, useFightLayout } from '../fight-layout.ts';
import { stepFrom } from '../PickRow.tsx';
import { TurnRow } from './TurnRow.tsx';
import { useOrdersFocus } from '../use-orders-focus.ts';
import { outcome, useFight } from './use-fight.ts';
import { LogWindow } from '../LogWindow.tsx';
import { chromeFightKey } from '../../render/key-help.ts';
import './battle.css';
import './battle-field.css';
import './battle-density.css';
import './battle-phone.css';
import './turn-row.css';
import './road-strip.css';
import './battle-motion.css';

/**
 * A Chrome fight with vehicles (reworked at Sam's asks, 2026-11-29, after the fantasy fight): the
 * round and End turn up top, the crew to flip through, the road, the acting operator's weapons and
 * numbered orders, and the log, laid out to fit the window (fight-layout.ts). Keys: 1 to 9 and 0
 * give orders, ↑ and ↓ switch weapon, ← and → flip through the crew, D is Done, and W is Wait.
 * `children` shows once the fight is decided.
 */
export function RoadFight(props: {
  title: string;
  underground?: boolean;
  battle: Battle;
  rng: Rng;
  children?: ComponentChildren;
}) {
  const { battle, rng } = props;
  const [target, setTarget] = useState<string | null>(null);
  // The orders' tab, back to Combat whenever someone else acts.
  const [tab, setTab] = useState<{ actor: string | null; tab: OrdersTab }>({
    actor: null,
    tab: 'combat',
  });
  /** The weapon each operator has in hand, kept for the fight: only the player changes it. */
  const [held, setHeld] = useState<Readonly<Record<string, string>>>({});
  const [patient, setPatient] = useState<string | null>(null);
  const layout = useFightLayout();
  const fight = useFight(battle, rng);
  const { actors, actorId, current, live, exit, flow, setPicked, onAct, lines } = fight;
  const screen = useOrdersFocus(['.battle-orders']);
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

  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keys.current = (e) => {
    const el = e.target as HTMLElement | null;
    if (!live || !isShortcut(e)) return;
    const does = chromeFightKey(e.key);
    if (!does) return;
    // A held key gives one order, and never plays on into the next turn.
    if (e.repeat && ('order' in does || 'turn' in does)) return;
    if ('turn' in does) {
      fight.turnKey(does.turn, e);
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
      fight.flip(does.flip);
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
    fx: fight.fx,
    stamp: fight.stamp,
    party: fieldSide(battle, 'party', cwn.vehicles),
    enemy: fieldSide(battle, 'enemy', cwn.vehicles),
    actor: current?.id ?? null,
    target: battle.winner ? null : (aimed?.id ?? null),
    canPick: (c: FieldChip) => live && (able.has(c.id) || foeIds.has(c.id)),
    onPick: (c: FieldChip) => (c.side === 'party' ? setPicked(c.id) : setTarget(c.id)),
  };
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
        onEndTurn={fight.onEndTurn}
        justEnded={flow.justEnded}
        onAuto={fight.auto}
        log={phone && !idle ? lines : null}
        after={props.children}
      />
      {live && (
        <TurnRow
          actors={actors}
          flow={flow}
          picked={actorId}
          onPick={setPicked}
          onDone={fight.onDone}
        />
      )}
      <BattleNote
        message={fight.message}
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
            <button type="button" onClick={() => fight.answerExit(true)}>
              Drive away
            </button>
            <button type="button" onClick={() => fight.answerExit(false)}>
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
