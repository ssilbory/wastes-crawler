import { isFinished, type Actor } from '../../render/cwn-turn.ts';
import { DoneButton, EndingSoon } from './DoneButton.tsx';
import { PickRow } from '../PickRow.tsx';
import type { TurnFlow } from './use-turn-flow.ts';

/** What an operator has left this turn. */
export const ActingPips = ({ actor: a }: { actor: Actor }) => (
  <span
    class="acting-pips"
    title={`Main ${a.main ? 'ready' : 'spent'}, Move ${a.move ? 'ready' : 'spent'}`}
  >
    <span class={a.main ? 'pip-on' : 'pip-off'}>Main</span>{' '}
    <span class={a.move ? 'pip-on' : 'pip-off'}>Move</span>
  </span>
);

/**
 * The crew to flip through, with what each has left, and the button for the one acting: Done, or
 * Wait in its place while the turn is about to end by itself.
 */
export function TurnRow(props: {
  actors: readonly Actor[];
  flow: TurnFlow;
  picked: string | null;
  onPick: (id: string) => void;
  onDone: () => void;
}) {
  const { actors, flow } = props;
  const { done } = flow;
  return (
    <div class="turn-row">
      <PickRow
        label="Acting"
        of="operator"
        picked={props.picked}
        onPick={props.onPick}
        items={actors.map((a) => ({
          key: a.id,
          name: a.name,
          finished: isFinished(a, done),
          more: <ActingPips actor={a} />,
        }))}
      />
      {actors.length > 0 && <DoneButton flow={flow} onDone={props.onDone} />}
      <EndingSoon ending={flow.ending} />
    </div>
  );
}
