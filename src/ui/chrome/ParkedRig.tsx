import { CHASE_ART, type ChaseArt } from '../../render/chase-art.ts';

export interface ParkedRigProps {
  art: ChaseArt;
  ram: boolean;
}

export function ParkedRig({ art, ram }: ParkedRigProps) {
  const vehicle = CHASE_ART[art];
  return (
    <g transform="translate(55 33) scale(.53)">
      <path d={vehicle.body} fill="#9da6a0" stroke="#282d34" stroke-width="2" />
      {art === 'truck' && (
        <>
          <path d="M15-26h11l7 8H15z" fill="#425866" />
          <path d="M-37-35H9v3h-46z M-35-26h2v11h-2z M-29-26h2v11h-2z" fill="#c3b493" />
          <path d="M34-15h4v3h-4z" fill="#ffe7a3" />
        </>
      )}
      {ram && <path d={art === 'bike' ? 'M14-9h4l4 6h-7z' : 'M30-14h5l7 11H32z'} fill="#d69962" />}
      <path d={vehicle.wheels} fill="#20242c" stroke="#6f7371" stroke-width="2" />
    </g>
  );
}
