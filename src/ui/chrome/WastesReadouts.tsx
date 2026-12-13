import type { ComponentChildren } from 'preact';
import type { Operator } from '../../data/schemas/cwn/index.ts';
import { crewLabel } from './level-progress.ts';

export type WastesScreen = 'map' | 'town' | 'crew';

/** The way between the map, the crew and rig, a town, and making an operator. */
export function WastesTabs(props: {
  screen: WastesScreen;
  crew: Operator[];
  town: string | null;
  onCreateOperator: (() => void) | null;
  onScreen: (s: WastesScreen) => void;
}) {
  const tab = (s: WastesScreen, label: string) => (
    <button type="button" aria-pressed={props.screen === s} onClick={() => props.onScreen(s)}>
      {label}
    </button>
  );
  return (
    <nav class="actions hud-tabs" aria-label="Screens">
      {tab('map', 'Map')}
      {tab('crew', crewLabel(props.crew))}
      {props.town && tab('town', props.town)}
      {props.onCreateOperator && (
        <button type="button" onClick={props.onCreateOperator}>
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
  target: ComponentChildren;
  status: ComponentChildren;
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
        <strong>{props.target}</strong>
      </div>
      <div class="readout-status">
        <small>Status</small>
        {props.status}
      </div>
      {props.tabs}
    </section>
  );
}
