import { useState } from 'preact/hooks';
import type { BattleResult } from '../../game/combat/battle.ts';
import { outcomeText, roundsText, sideTitles } from '../../render/arena-view.ts';
import type { KnownFoe } from '../../render/bestiary-view.ts';
import { turnOrder } from '../../render/fight-fx.ts';
import { reachOf } from '../../render/fight-reach.ts';
import { FIGHT_KEYS } from '../../render/key-help.ts';
import { onPhone, useFightLayout } from '../fight-layout.ts';
import { useOrdersFocus } from '../use-orders-focus.ts';
import { KeyHelp } from '../world/KeyHelp.tsx';
import { Field } from './Field.tsx';
import { FightBar } from './FightBar.tsx';
import { BattleLog, FightNote, LiveLog } from './FightLog.tsx';
import { FightersWindow } from './FightersWindow.tsx';
import { DefaultSelect, OrdersPanel } from './OrdersPanel.tsx';
import { RescuePanel } from './RescuePanel.tsx';
import { ResultStrip } from './ResultStrip.tsx';
import { TurnStrip } from './TurnStrip.tsx';
import { useFightSession, type FightOptions } from './use-fight-session.ts';

/**
 * Where focus goes when what had it is gone: the orders, the dying to tend, or how it ended. Never
 * a button, which a key still held would press.
 */
const NEXT = ['.commands', '.rescue', '.result'];

/** A party fight with the player's orders: the arena's, and the overland map's encounters. */
export function FightScreen(
  props: FightOptions & {
    /** Whether the player may walk away mid-fight (the arena), or must see it through. */
    canLeave: boolean;
    doneLabel: string;
    /** Monsters the party has named with Know, shown with their statistics. */
    known?: KnownFoe[];
    /** No fight, only the dying to tend: a trap's fallen (trap-falls.ts). */
    aftermath?: boolean;
    onDone: (result: BattleResult | null) => void;
  },
) {
  const fight = useFightSession(props);
  const { battle: b, actor, changes, result, log } = fight;
  const [fighters, setFighters] = useState(false);
  const layout = useFightLayout();
  const phone = onPhone(layout);
  const screen = useOrdersFocus(NEXT, { whole: true });
  const reach = actor && !result ? reachOf(b, actor) : undefined;
  const ordering = actor !== null && !result;

  const record = (sheet: boolean) => (
    <>
      <ResultStrip key={changes.logFrom} changes={changes} live={!phone} />
      <BattleLog
        lines={log}
        from={changes.logFrom}
        sides={b.logSides}
        names={sideTitles(b)}
        sheet={sheet}
        live={!phone}
      />
    </>
  );
  const leave = (result || props.canLeave) && (
    <button
      type="button"
      class={result ? 'fight-done' : 'secondary fight-done'}
      onClick={() => props.onDone(result)}
    >
      {result ? props.doneLabel : 'Leave fight'}
    </button>
  );
  const openFighters = (close: () => void) => (
    <button
      type="button"
      class="secondary"
      onClick={() => {
        close();
        setFighters(true);
      }}
    >
      Fighters
    </button>
  );
  const more = (close: () => void) => {
    const closing = (act: () => void) => () => {
      close();
      act();
    };
    return (
      <>
        {!b.outcome && (
          <>
            <button type="button" onClick={closing(fight.defaultsForRound)}>
              Defaults for the round
            </button>
            <button type="button" onClick={closing(fight.auto)}>
              Auto-resolve
            </button>
          </>
        )}
        {phone && ordering && <DefaultSelect preset={fight.preset} onPreset={fight.setPreset} />}
        {openFighters(close)}
        {!phone && !b.outcome && <KeyHelp rows={FIGHT_KEYS} />}
        {leave}
      </>
    );
  };

  return (
    <div
      ref={(el) => {
        screen.current = el;
      }}
      class={`fight fight-${layout}${result ? ' fight-idle' : ''}`}
    >
      <FightBar
        round={b.round}
        phone={phone}
        more={result ? null : more}
        log={phone && !result ? record(true) : null}
      >
        {phone && !b.outcome && <KeyHelp rows={FIGHT_KEYS} />}
        {result && openFighters(() => {})}
        {result && leave}
      </FightBar>
      {result ? (
        <p class="result" role="status" tabIndex={-1}>
          {props.aftermath
            ? `${result.deaths === 0 ? 'The fallen live' : `${result.deaths} dead`}.`
            : `${outcomeText(b, result.outcome)} ${roundsText(result.rounds)}; ${
                result.deaths === 0 ? 'no one died' : `${result.deaths} dead`
              }.`}
        </p>
      ) : (
        !b.outcome &&
        !props.aftermath && (
          <TurnStrip turns={turnOrder(b, actor?.id ?? null)} round={b.round} arrows={!phone} />
        )
      )}
      <Field
        far={fight.far}
        near={fight.near}
        highlighted={fight.highlighted}
        onConfirm={fight.confirm}
        aiming={fight.targets.length > 0}
        activeId={actor?.id ?? null}
        targetIds={fight.targetIds}
        changedIds={changes.ids}
        effects={changes.effects}
        batchKey={changes.logFrom}
        notes={fight.notes}
        reach={fight.current ? undefined : reach}
        onPick={fight.pickTarget}
        nearOnly={props.aftermath ?? false}
      />
      {phone && <LiveLog lines={log} from={changes.logFrom} />}
      {phone && !result && <FightNote lines={log} />}
      {ordering && <OrdersPanel fight={fight} phone={phone} />}
      {b.outcome && !result && <RescuePanel battle={b} turn={fight.turn} onTend={fight.tend} />}
      {(!phone || result) && <div class="fight-record">{record(false)}</div>}
      {fighters && (
        <FightersWindow
          battle={b}
          reach={reach}
          known={props.known ?? []}
          onClose={() => setFighters(false)}
        />
      )}
    </div>
  );
}
