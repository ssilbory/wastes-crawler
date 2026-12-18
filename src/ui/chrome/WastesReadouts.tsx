import type { ComponentChildren } from 'preact';
import type { Operator } from '../../data/schemas/cwn/index.ts';
import { crewLabel, hasLevelChoices } from '../../render/level-progress.ts';

export type WastesScreen = 'map' | 'town' | 'crew';

/** The way between the map, the crew and rig, a town, and making an operator. */
export function WastesTabs(props: {
  screen: WastesScreen;
  crew: Operator[];
  town: string | null;
  onCreateOperator: (() => void) | null;
  onScreen: (s: WastesScreen) => void;
  /** Level ups show as a dot, to save room. */
  compact?: boolean;
}) {
  const tab = (s: WastesScreen, label: ComponentChildren) => (
    <button type="button" aria-pressed={props.screen === s} onClick={() => props.onScreen(s)}>
      {label}
    </button>
  );
  return (
    <nav class="actions hud-tabs" aria-label="Screens">
      {tab('map', 'Map')}
      {tab(
        'crew',
        props.compact && props.crew.some(hasLevelChoices) ? (
          <>
            Crew and rig
            <span class="due-dot" aria-hidden="true" />
            <span class="sr-only"> · Level ups</span>
          </>
        ) : (
          crewLabel(props.crew)
        ),
      )}
      {props.town && tab('town', props.town)}
      {props.onCreateOperator && (
        <button type="button" class="tab-create" onClick={props.onCreateOperator}>
          Character creation
        </button>
      )}
    </nav>
  );
}

/** Location, Target, and Status readouts, with the screen tabs on their own row when given. */
export function Readouts(props: {
  heading: ComponentChildren;
  location: ComponentChildren;
  /** Cut off past two lines, and shown in full on hover. */
  target: string;
  status: ComponentChildren;
  /** Beside the status: the parked rig's button. */
  aside?: ComponentChildren;
  tabs?: ComponentChildren;
}) {
  return (
    <section class="world-bar exploration-readouts wastes-readouts" aria-label="Status">
      <div class="readout-location">
        <small>Location</small>
        <h1>{props.heading}</h1>
        {props.location}
      </div>
      <div class="readout-target">
        <small>Target</small>
        <strong title={props.target}>{props.target}</strong>
      </div>
      <div class="readout-status">
        <small>Status</small>
        {props.status}
      </div>
      {props.aside && <div class="readout-aside">{props.aside}</div>}
      {props.tabs}
    </section>
  );
}
