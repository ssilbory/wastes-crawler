import { CHASE_ART, type ChaseArt } from '../../render/chase-art.ts';

export interface ParkedRigProps {
  /** Null with no rig here. */
  art: ChaseArt | null;
  ram: boolean;
}

export function ParkedRig({ art, ram, panorama }: ParkedRigProps & { panorama?: boolean }) {
  if (!art) return null;
  const vehicle = CHASE_ART[art];
  const transform = panorama ? 'translate(134 57) scale(.72)' : 'translate(55 33) scale(.53)';
  return (
    <g transform={transform}>
      <path d={vehicle.body} fill="#9da6a0" stroke="#282d34" stroke-width="2" />
      {panorama && (
        <>
          <path d={vehicle.trim} fill="#c3b493" />
          <path d={vehicle.glass} fill="#425866" />
        </>
      )}
      {!panorama && art === 'truck' && (
        <>
          <path d="M15-26h11l7 8H15z" fill="#425866" />
          <path d="M-37-35H9v3h-46z M-35-26h2v11h-2z M-29-26h2v11h-2z" fill="#c3b493" />
        </>
      )}
      {panorama && art === 'truck' && (
        <>
          <path d="M-39-38H5v2h-44z M7-28h17v2H7z M11-25h3v5h-3z" fill="#e8d0a2" />
          <path
            d="M-39-17H4v3h-43z M-38-31h2v12h-2z M-10-31h2v12h-2z M7-18h2v7H7z M11-17h5v2h-5z"
            fill="#566071"
          />
          <path d="M-33-29h19v2h-19z M-33-25h12v2h-12z M-40-14h3v4h-3z" fill="#ad5145" />
        </>
      )}
      {art === 'truck' && <path d="M34-15h4v3h-4z" fill="#ffe7a3" />}
      {ram && <path d={art === 'bike' ? 'M14-9h4l4 6h-7z' : 'M30-14h5l7 11H32z'} fill="#d69962" />}
      <path d={vehicle.wheels} fill="#20242c" stroke="#6f7371" stroke-width="2" />
      {panorama && art === 'truck' && (
        <path d="M-32-10h6v6h-6z M-16-10h6v6h-6z M26-10h6v6h-6z" fill="#7f7e7b" />
      )}
    </g>
  );
}
