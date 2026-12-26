import { isFinished, type Actor } from '../../render/cwn-turn.ts';
import { PickRow } from './PickRow.tsx';
import type { TurnFlow } from './use-turn-flow.ts';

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
  const { done, ending } = flow;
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
          more: (
            <span
              class="acting-pips"
              title={`Main ${a.main ? 'ready' : 'spent'}, Move ${a.move ? 'ready' : 'spent'}`}
            >
              <span class={a.main ? 'pip-on' : 'pip-off'}>Main</span>{' '}
              <span class={a.move ? 'pip-on' : 'pip-off'}>Move</span>
            </span>
          ),
        }))}
      />
      {actors.length > 0 && (
        <button
          type="button"
          class={ending ? 'turn-next turn-wait create' : 'turn-next'}
          aria-disabled={flow.parked}
          aria-label={ending ? 'Wait, turn ending' : undefined}
          title={
            ending
              ? 'Everyone has acted and the turn is about to end: stop it'
              : 'Finish with this operator'
          }
          onClick={ending ? flow.wait : props.onDone}
        >
          <span>
            <kbd aria-hidden="true">{ending ? 'W' : 'D'}</kbd>
            {ending ? 'Wait' : 'Done'}
          </span>
          {ending && <span class="turn-why">turn ending</span>}
        </button>
      )}
      <p class="sr-only" aria-live="polite">
        {ending && 'Everyone has acted. The turn is about to end. Wait stops it.'}
      </p>
    </div>
  );
}
