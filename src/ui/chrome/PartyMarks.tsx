import { CHASE_ART, type ChaseArt } from '../../render/chase-art.ts';

const CORNERS = 'M-12-3v-4h5M7-7h5v4M12 3v4H7M-7 7h-5V3';

const Brackets = ({ stroke }: { stroke: string }) => (
  <>
    <path d={CORNERS} stroke="#0c2431" stroke-width="3" fill="none" />
    <path d={CORNERS} stroke={stroke} stroke-width="1.4" fill="none" />
  </>
);

/** The rig on the map, in cyan brackets with the crew in it and amber ones while parked. */
export function Rig({ art, parked }: { art: ChaseArt; parked?: boolean }) {
  const v = CHASE_ART[art];
  const scale = art === 'bike' ? 0.43 : 0.26;
  return (
    <g class="chart-rig" data-chassis={art} data-parked={parked || undefined}>
      <Brackets stroke={parked ? '#ffc861' : '#85ffff'} />
      <g transform={`translate(0 5) scale(${scale})`}>
        <path
          d={v.body}
          fill={parked ? '#c9a05a' : '#29e3f1'}
          stroke="#10202b"
          stroke-width="9"
          paint-order="stroke"
        />
        <path d={v.trim} fill={parked ? '#ffe9bd' : '#edffff'} />
        <path d={v.glass} fill="#133046" />
        <path d={v.wheels} fill="#101521" stroke="#baffff" stroke-width="2" />
      </g>
    </g>
  );
}

const WALKER = 'M-1.5-6h3v3h-3zM-2.5-2.5h5v4h-1V6h-1.2V2h-.6v4h-1.2V1.5h-1z';

/** The party on foot: two walkers in the cyan brackets of whoever the player travels with. */
export function Walkers() {
  return (
    <g class="chart-rig chart-walkers">
      <Brackets stroke="#85ffff" />
      <g stroke="#10202b" stroke-width="2.4" paint-order="stroke">
        <path d={WALKER} fill="#29e3f1" transform="translate(-4 -.5)" />
        <path d={WALKER} fill="#edffff" transform="translate(4 .5)" />
      </g>
    </g>
  );
}
