import type { ComponentChildren } from 'preact';

export type WastesScreen = 'map' | 'town' | 'crew';

/** The way between the map, the crew and rig, a town, and making an operator. */
export function WastesTabs(props: {
  screen: WastesScreen;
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
      {tab('crew', 'Crew and rig')}
      {props.town && tab('town', props.town)}
      {props.onCreateOperator && (
        <button type="button" onClick={props.onCreateOperator}>
          Character creation
        </button>
      )}
    </nav>
  );
}

/**
 * The Location, Target, and Status readouts over the map and the crawl, as the fantasy screens
 * have them, with the screen tabs on a row of their own under them when given.
 */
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
