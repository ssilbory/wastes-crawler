import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { levelPlan } from '../../game/character/advance.ts';
import { levelUpMember, trainMember } from '../../game/world/training.ts';
import { spendPoints, type LevelLoadout, type SpendStep } from '../../game/character/training.ts';
import type { World } from '../../game/world/types.ts';
import { levelSummary } from '../../render/level-view.ts';
import { data } from '../builder/data.ts';
import { useDoubleClickGuard } from '../double-click.ts';
import { Pages } from '../Pages.tsx';
import { cue } from '../sound.ts';
import { LevelPopup, LevelSteps } from './LevelSteps.tsx';
import type { Act } from './TownScreen.tsx';

/** Leveling up as a popup, one level after another. */
export function LevelUpDialog(props: {
  world: World;
  memberId: string;
  act: Act;
  onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const guard = useDoubleClickGuard();
  const [summary, setSummary] = useState<string[] | null>(null);
  const [round, setRound] = useState(0);
  const [turns, setTurns] = useState(0);
  // A new step starts from its top, and its button may be one that can't be pressed yet.
  useLayoutEffect(() => {
    if (turns > 0) box.current?.querySelector<HTMLElement>('.pages-box')?.focus();
  }, [turns]);
  const onTurn = () => setTurns((n) => n + 1);
  const m = props.world.members.find((x) => x.id === props.memberId);
  if (!m) return null;
  const c = m.character;
  const plan = levelPlan(data, c);
  const commit = (
    choices: Parameters<typeof levelUpMember>[3],
    spend: SpendStep[],
    loadout: LevelLoadout,
  ) => {
    const before = c;
    let done = false;
    props.act(() => {
      const r = plan
        ? cue(levelUpMember(props.world, data, m.id, choices, spend, loadout), 'level')
        : trainMember(props.world, data, m.id, (x) => spendPoints(data, x, spend));
      done = r.ok;
      return r;
    });
    if (!done) return;
    if (plan) {
      setSummary(levelSummary(data, before, m.character));
      onTurn();
    } else props.onClose();
  };
  return (
    <div ref={box} onClickCapture={guard}>
      {summary ? (
        <LevelPopup
          character={c}
          onClose={props.onClose}
          footer={
            <>
              {plan && (
                <button
                  type="button"
                  onClick={() => {
                    setSummary(null);
                    setRound(round + 1);
                    onTurn();
                  }}
                >
                  Next level
                </button>
              )}
              <button type="button" class={plan ? 'secondary' : undefined} onClick={props.onClose}>
                Done
              </button>
            </>
          }
        >
          <section class="level-screen" aria-label="Level up summary">
            <Pages label="Level up summary">
              <ul>
                {summary.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            </Pages>
          </section>
        </LevelPopup>
      ) : (
        <LevelSteps
          key={`${round}-${c.xp}-${plan?.classLevel ?? 0}`}
          character={c}
          plan={plan}
          onCommit={commit}
          onTurn={onTurn}
          onClose={props.onClose}
        />
      )}
    </div>
  );
}
