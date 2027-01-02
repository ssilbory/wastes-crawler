import type { World } from '../../game/world/types.ts';

/** What the party can do from its hex: plan or play the quarter, ride, visit, go down, or cross. */
export function MapActions(props: {
  world: World;
  canPlan: boolean;
  /** The quarter's plan is to hike, not camp. */
  hiking: boolean;
  town: string | undefined;
  way: { name: string; level: number | null } | undefined;
  road: string | undefined;
  onPlan: () => void;
  onRide: () => void;
  onPass: () => void;
  onTravel: () => void;
  onTown: () => void;
  onEnter: () => void;
  onCross: () => void;
}) {
  const { world: w, canPlan, town, way, road } = props;
  const targeted = w.destination !== null;
  const free = !w.encounter && !w.coach;
  return (
    <>
      {canPlan && (
        <button type="button" onClick={props.onPlan}>
          {w.coach ? 'Coach' : 'Plan'}
        </button>
      )}
      {canPlan && w.coach && (
        <button type="button" onClick={props.onRide}>
          Ride on
        </button>
      )}
      {canPlan && !w.coach && (
        <button type="button" aria-keyshortcuts={targeted ? 'Q Space' : 'Q'} onClick={props.onPass}>
          {props.hiking ? 'Hike' : 'Camp'} for the quarter
        </button>
      )}
      {canPlan && !w.coach && targeted && (
        <button type="button" aria-keyshortcuts="G" onClick={props.onTravel}>
          Travel on
        </button>
      )}
      {town && free && (
        <button
          type="button"
          class="bar-go"
          aria-keyshortcuts={targeted ? 'T' : 'T Space'}
          onClick={props.onTown}
        >
          Visit {town}
        </button>
      )}
      {way && free && (
        <button
          type="button"
          class="bar-go"
          aria-keyshortcuts={town || targeted ? undefined : 'Space'}
          onClick={props.onEnter}
        >
          Enter {way.name}
          {way.level !== null && ` (for level ${way.level})`}
        </button>
      )}
      {road && free && (
        <button type="button" class="bar-go" onClick={props.onCross}>
          Take {road}
        </button>
      )}
    </>
  );
}
