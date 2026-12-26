import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import { CHROME_FIGHT_KEYS } from '../../render/key-help.ts';
import { LogWindow, type LogLine } from '../LogWindow.tsx';
import { Popup } from '../Popup.tsx';
import { KeyHelp } from '../world/KeyHelp.tsx';

/** A fight's title and what it came to, with the round's buttons, or `after` once it is decided. */
export function BattleBar(props: {
  title: string;
  round: number;
  outcome: string | null;
  live: boolean;
  onEndTurn: () => void;
  /** A turn has only just ended: End turn takes no second press yet. */
  justEnded: boolean;
  onAuto: () => void;
  /** The fight's lines, for a button that opens them; null where the log is on the screen. */
  log: readonly LogLine[] | null;
  after: ComponentChildren;
}) {
  const [reading, setReading] = useState(false);
  return (
    <div class="screen-head battle-bar">
      <h1>
        {props.title}, round {props.round}
      </h1>
      {props.outcome && <p role="status">{props.outcome}</p>}
      <div class="actions">
        {props.live && (
          <>
            <button type="button" aria-disabled={props.justEnded} onClick={props.onEndTurn}>
              End turn
            </button>
            <button type="button" onClick={props.onAuto}>
              Auto-resolve
            </button>
          </>
        )}
        {props.outcome && props.after}
        {props.live && <KeyHelp rows={CHROME_FIGHT_KEYS} />}
      </div>
      {props.log && (
        <button type="button" class="secondary" onClick={() => setReading(true)}>
          Log
        </button>
      )}
      {reading && props.log && (
        <Popup size="screen" label="Log" title="Log" onClose={() => setReading(false)}>
          <LogWindow
            label="Fight log"
            lines={props.log}
            newest="bottom"
            rows={6}
            fill
            live={false}
          />
        </Popup>
      )}
    </div>
  );
}
