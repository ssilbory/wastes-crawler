import type { TurnFlow } from './use-turn-flow.ts';

/** The button for the one acting: Done, or Wait in its place while the turn is about to end by itself. */
export function DoneButton(props: { flow: TurnFlow; onDone: () => void }) {
  const { flow } = props;
  const { ending } = flow;
  return (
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
  );
}

/** Tells a screen reader that the turn is about to end. */
export const EndingSoon = (props: { ending: boolean }) => (
  <p class="sr-only" aria-live="polite">
    {props.ending && 'Everyone has acted. The turn is about to end. Wait stops it.'}
  </p>
);
