import { ResultStrip } from './ResultStrip.tsx';
import { useEffect, useState } from 'preact/hooks';
import { runRound, type BattleResult } from '../../game/combat/battle.ts';
import type { Battle } from '../../game/combat/types.ts';
import { outcomeText, roundsText, sideTitles, sideView } from '../../render/arena-view.ts';
import { onPhone, useFightLayout } from '../fight-layout.ts';
import { Field } from './Field.tsx';
import { FightBar } from './FightBar.tsx';
import { BattleLog, FightNote, LiveLog } from './FightLog.tsx';
import { batch, startBattle, type Changes, type FightSetup } from './fight.ts';

interface Session {
  battle: Battle;
  changes: Changes;
  result: BattleResult | null;
}

const SPEEDS = [
  { label: 'Slow', ms: 1500 },
  { label: 'Normal', ms: 700 },
  { label: 'Fast', ms: 250 },
];

export function SpectatorScreen(props: {
  setup: FightSetup & { kind: 'spectator' };
  onLeave: () => void;
}) {
  const [session, setSession] = useState<Session>(() => ({
    battle: startBattle(props.setup),
    changes: { logFrom: 0, ids: new Set() },
    result: null,
  }));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(700);
  const { battle: b, changes, result } = session;

  const run = (fn: () => void) => setSession({ battle: b, ...batch(b, fn) });
  const step = () => run(() => runRound(b));
  const toEnd = () =>
    run(() => {
      while (!b.outcome) runRound(b);
    });

  useEffect(() => {
    if (!playing || result) return;
    const timer = setInterval(() => {
      if (!b.outcome) setSession({ battle: b, ...batch(b, () => runRound(b)) });
    }, speed);
    return () => clearInterval(timer);
  }, [playing, speed, result, b]);

  const layout = useFightLayout();
  const phone = onPhone(layout);
  const record = (sheet: boolean) => (
    <>
      <ResultStrip key={changes.logFrom} changes={changes} live={!phone} />
      <BattleLog
        lines={b.log ?? []}
        from={changes.logFrom}
        sides={b.logSides}
        names={sideTitles(b)}
        sheet={sheet}
        live={!phone}
      />
    </>
  );
  const leave = (
    <button type="button" class="secondary" onClick={props.onLeave}>
      {result ? 'New fight' : 'Leave fight'}
    </button>
  );
  const more = (close: () => void) => (
    <>
      <button
        type="button"
        onClick={() => {
          close();
          toEnd();
        }}
      >
        Run to the end
      </button>
      <label>
        Speed{' '}
        <select
          value={speed}
          onChange={(e) => setSpeed(Number((e.target as HTMLSelectElement).value))}
        >
          {SPEEDS.map((s) => (
            <option key={s.ms} value={s.ms}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
      {leave}
    </>
  );

  return (
    <div class={`fight fight-${layout} fight-idle fight-watched`}>
      <FightBar
        round={b.round}
        phone={phone}
        more={result ? null : more}
        log={phone ? record(true) : null}
      >
        {!result && (
          <>
            <button type="button" onClick={() => setPlaying(!playing)}>
              {playing ? 'Pause' : 'Play'}
            </button>
            <button type="button" disabled={playing} onClick={step}>
              Step round
            </button>
          </>
        )}
        {result && leave}
      </FightBar>
      {result && (
        <p class="result" role="status">
          {outcomeText(b, result.outcome)} {roundsText(result.rounds)}.
        </p>
      )}
      <Field
        far={sideView(b, 'enemy')}
        near={sideView(b, 'party')}
        changedIds={changes.ids}
        effects={changes.effects}
        batchKey={changes.logFrom}
      />
      {phone ? (
        <>
          <LiveLog lines={b.log ?? []} from={changes.logFrom} />
          <FightNote lines={b.log ?? []} />
        </>
      ) : (
        <div class="fight-record">{record(false)}</div>
      )}
    </div>
  );
}
