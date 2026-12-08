import { CHASE_ART, type ChaseArt } from '../../render/chase-art.ts';

export function VehicleArt(props: { art: ChaseArt; flip?: boolean }) {
  const art = CHASE_ART[props.art];
  return (
    <g
      class={`vehicle-art vehicle-${props.art}`}
      transform={props.flip ? 'scale(-1 1)' : undefined}
      aria-hidden="true"
    >
      <path class="vehicle-shell" d={art.body} />
      <path class="vehicle-running-gear" d={art.wheels} />
      <path class="vehicle-glass" d={art.glass} />
      <path class="vehicle-trim" d={art.trim} />
    </g>
  );
}

/** The wake and brake light sit behind the body, clear of labels and targeting. */
export function RoadWake(props: { art: ChaseArt; braking?: boolean }) {
  const rear = props.art === 'bike' ? -18 : props.art === 'car' ? -36 : -41;
  return (
    <g class="road-wake" transform={`translate(${rear} 0)`} aria-hidden="true">
      <path class="road-dust" d="M-2-3H-12L-17-6H-28L-32-3H-41V1H-8Z" />
      <path class="road-dust road-dust-far" d="M-14-4H-22L-27-8H-37L-41-5H-48V0H-32Z" />
      {props.braking && <path class="road-brake" d="M-5-12H1V-8H-5ZM-9-14H-4V-11H-9Z" />}
    </g>
  );
}
