import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Operator } from '../../../data/schemas/cwn/index.ts';
import type { Action } from '../../../game/cwn/combat/actions.ts';
import type { Battle } from '../../../game/cwn/combat/types.ts';
import type { BattleEffects } from '../../../render/fight-cues.ts';
import { shownAt, type Beat } from '../../../render/foot/beats.ts';
import { handIndex, handsOf } from '../../../render/foot/foot-hands.ts';
import { freeSpots, mostPieces } from '../../../render/foot/foot-cover.ts';
import { rowForKey, shownRows } from '../../../render/foot/foot-list.ts';
import { reasonText, type Picked } from '../../../render/foot/foot-orders.ts';
import {
  canTake,
  foesInReach,
  nextAim,
  pressOn,
  stillPicked,
} from '../../../render/foot/foot-pick.ts';
import { asShown, footFighters, shortName } from '../../../render/foot/foot-view.ts';
import { FOOT_FIGHT_KEYS, footFightKey } from '../../../render/key-help.ts';
import type { Rng } from '../../../rules/rng.ts';
import { isShortcut } from '../../keys.ts';
import { useMedia } from '../../media.ts';
import { useSettings } from '../../settings-store.ts';
import { LogWindow } from '../../LogWindow.tsx';
import { BattleBar } from '../BattleBar.tsx';
import { BattleNote, FootNote } from '../BattleNote.tsx';
import { cwn, figures } from '../data.ts';
import { DoneButton } from '../DoneButton.tsx';
import { onPhone, useFightLayout } from '../fight-layout.ts';
import { stepFrom } from '../PickRow.tsx';
import { outcome, useFight } from '../use-fight.ts';
import { useOrdersFocus } from '../use-orders-focus.ts';
import { FootMore } from './FootMore.tsx';
import { FootPanel, TellingPanel } from './FootPanel.tsx';
import { FootScene } from './FootScene.tsx';
import { FootStrip, TellingStrip } from './FootStrip.tsx';
import { looksOf } from './looks.ts';
import { useReplay } from './use-replay.ts';
import '../battle.css';
import '../turn-row.css';
import '../operator-portrait.css';
import './foot-screen.css';
import './foot-scene.css';
import './foot-plate.css';
import './foot-panel.css';
import './foot-orders.css';
import './foot-phone.css';
import './foot-phone-orders.css';

/** The scene over the orders, or beside them on a phone held sideways. */
const SHAPE = { stacked: 'wide', split: 'wide', tall: 'upright', side: 'sideways' } as const;

const NO_EFFECTS: BattleEffects = { cues: new Map(), numbers: new Map() };

/**
 * A Chrome fight on foot (Sam's calls, 2026-12-26): the crew to pick from up top, the fight seen
 * from the side, and orders for whoever is picked. Press a foe, then an order; every order has a key
 * of its own (render/foot/foot-orders.ts). The rest are behind More. The foes' turn is told one
 * attack at a time, unless the settings say not to. `children` shows once the fight is decided.
 */
export function FootFight(props: {
  title: string;
  underground: boolean;
  battle: Battle;
  operators: readonly Operator[];
  rng: Rng;
  children?: ComponentChildren;
}) {
  const { battle, rng } = props;
  const layout = useFightLayout();
  const phone = onPhone(layout);
  const replay = useReplay(battle, () => {
    setOwn(null);
    setToldAt(fight.stamp);
    fight.flow.ended();
  });
  const fight = useFight(battle, rng, replay);
  const screen = useOrdersFocus({ whole: true });
  const { actorId, current, live, flow, lines, setMessage } = fight;
  const { told } = replay;
  const [target, setTarget] = useState<string | undefined>();
  const [picking, setPicking] = useState<{
    actor: string | null;
    round: number;
    picked: Picked;
  } | null>(null);
  // A spot is picked for the move at hand, and not for a later turn.
  const kept =
    picking?.actor === actorId && (picking.picked.kind !== 'spot' || picking.round === battle.round)
      ? picking.picked
      : null;
  /** The weapon each operator has in hand, kept for the fight: only the player changes it. */
  const [held, setHeld] = useState<Readonly<Record<string, string>>>({});
  const [more, setMore] = useState(false);
  /** The attack just ordered, shown for a moment after the step it was given in, and no other. */
  const [own, setOwn] = useState<{ beat: Beat | null; stamp: number } | null>(null);
  /** The step last told: its numbers have been seen, and don't show again. */
  const [toldAt, setToldAt] = useState<number | null>(null);
  const fx = toldAt === fight.stamp ? NO_EFFECTS : fight.fx;

  const short = useMedia('(max-height: 700px)');
  const large = useSettings().textSize === 'large';
  const most = !phone ? 5 : layout === 'tall' && !short && !large ? 4 : 3;
  const foes = foesInReach(battle);
  const aimed = foes.find((c) => c.id === target) ?? foes[0];
  const hands = current ? handsOf(current) : [];
  const hand = handIndex(hands, held[actorId ?? '']);
  const picked: Picked = current ? stillPicked(battle, current, kept, aimed) : { kind: 'self' };
  const pick = (to: Picked) => {
    setMessage(null);
    if (to.kind === 'foe') setTarget(to.id);
    setPicking({ actor: actorId, round: battle.round, picked: to });
  };
  const rows = current ? shownRows(battle, current, picked, aimed, hand, most) : [];
  const onAct = (a: Action) => {
    const { taken, own: beat } = replay.giving(() => fight.onAct(a));
    if (!taken) return;
    if (picking?.picked.kind === 'spot') setPicking(null);
    setMore(false);
    setOwn({ beat, stamp: fight.stamp + 1 });
  };

  const beat = told?.beats[told.at] ?? null;
  const looks = looksOf(battle, props.operators);
  const then = told ? shownAt(battle, told.beats, told.at, told.before) : undefined;
  const fighters = footFighters(
    battle,
    { figures, npcs: cwn.npcs, looks },
    {
      actor: beat ? beat.actor : (current?.id ?? null),
      target: beat ? beat.target : (aimed?.id ?? null),
      recent: fx.numbers,
      hands: Object.fromEntries(
        battle.combatants.map((c) => [c.id, handIndex(handsOf(c), held[c.id])]),
      ),
    },
    then,
  );
  const fighter = (id: string | undefined) => fighters.find((f) => f.id === id) ?? null;
  const shortOf = (id: string) => {
    const c = battle.combatants.find((x) => x.id === id);
    return c ? shortName(battle, c) : '';
  };
  const press = (id: string) => {
    const to = current && pressOn(battle, current, id);
    if (!to) return;
    if (to.kind === 'act') fight.setPicked(id);
    else pick(to);
  };

  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keys.current = (e) => {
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
    if ('more' in does) return setMore(true);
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
    if (to !== undefined) takeUp(to);
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);
  const takeUp = (key: string) => setHeld({ ...held, [actorId ?? '']: key });

  const note = { message: more ? null : fight.message, over: flow.over, ending: flow.ending };
  // With no orders to give, there's room for the log.
  const idle = !current && !told;
  const log = (rows: number, reads: boolean) => (
    <LogWindow label="Fight log" lines={lines} newest="bottom" rows={rows} fill live={reads} />
  );
  return (
    <main
      ref={screen}
      class={`foot-screen foot-${SHAPE[layout]}${idle ? ' battle-idle' : ''}`}
      onKeyDown={(e) => {
        // Enter held on a button would press it over and over.
        if (e.repeat && e.key === 'Enter') e.preventDefault();
      }}
    >
      <BattleBar
        title={props.title}
        round={told?.round ?? battle.round}
        outcome={battle.winner && !told ? outcome(battle) : null}
        live={live}
        onEndTurn={fight.onEndTurn}
        justEnded={flow.justEnded}
        onAuto={phone ? null : fight.auto}
        log={idle ? null : lines}
        after={props.children}
        keys={FOOT_FIGHT_KEYS}
      />
      {told ? (
        <TellingStrip told={told} nameOf={shortOf} phone={phone} />
      ) : (
        live && (
          <FootStrip
            actors={fight.actors}
            shortOf={shortOf}
            looks={looks}
            flow={flow}
            picked={actorId}
            onPick={fight.setPicked}
          />
        )
      )}
      <FootScene
        fighters={fighters}
        place={battle.ground?.place ?? (props.underground ? 'tunnel' : 'street')}
        free={freeSpots(battle, asShown(battle, then))}
        pieces={mostPieces(battle)}
        spot={picked.kind === 'spot' && !told ? picked.id : null}
        canTake={(spot) => current !== undefined && canTake(battle, current, spot)}
        onSpot={(id) => pick({ kind: 'spot', id })}
        actor={current?.id ?? null}
        target={battle.winner ? null : (aimed?.id ?? null)}
        canPick={(f) => current !== undefined && pressOn(battle, current, f.id) !== null}
        onPick={(f) => press(f.id)}
        beat={beat}
        own={own?.stamp === fight.stamp ? own.beat : null}
        fx={fx}
        stamp={fight.stamp}
      />
      {phone && <BattleNote {...note} lines={told ? [] : lines} phone live={live} idle={idle} />}
      {told && <TellingPanel told={told} />}
      {current && (
        <FootPanel
          actor={current}
          short={shortOf(current.id)}
          picked={picked.kind === 'self' || picked.kind === 'spot' ? null : fighter(picked.id)}
          self={picked.kind === 'self'}
          aimed={fighter(aimed?.id)}
          phone={phone}
          hands={hands}
          hand={hand}
          rows={rows}
          onSelf={() => pick({ kind: 'self' })}
          onFoe={() => picked.kind !== 'foe' && aimed && pick({ kind: 'foe', id: aimed.id })}
          onHand={takeUp}
          onAct={onAct}
          onMore={() => setMore(true)}
          side={
            <>
              {log(3, true)}
              <FootNote {...note} />
            </>
          }
          done={<DoneButton flow={flow} onDone={fight.onDone} />}
        />
      )}
      {idle && log(3, !phone)}
      {more && current && (
        <FootMore
          battle={battle}
          actor={current}
          target={aimed}
          hand={hand}
          message={fight.message}
          onTarget={(id) => pick({ kind: 'foe', id })}
          onAct={onAct}
          onAuto={
            phone
              ? () => {
                  setMore(false);
                  fight.auto();
                }
              : null
          }
          onClose={() => setMore(false)}
        />
      )}
    </main>
  );
}
