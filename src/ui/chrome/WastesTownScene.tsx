import type { WastesSite } from '../../data/schemas/cwn/index.ts';
import { GateNineScene } from './GateNineScene.tsx';
import { LastHavenScene } from './LastHavenScene.tsx';
import { RustwaterScene } from './RustwaterScene.tsx';
import { ParkedRig, type ParkedRigProps } from './ParkedRig.tsx';

export function WastesTownScene({
  site,
  map,
  ...rig
}: ParkedRigProps & { site: WastesSite; map: string }) {
  if (site.id === 'gate-nine') return <GateNineScene {...rig} />;
  if (site.id === 'rustwater') return <RustwaterScene {...rig} />;
  if (site.id === 'last-haven') return <LastHavenScene {...rig} />;
  const suburbs = map === 'dead-suburbs';
  const deep = map === 'deep-wastes';
  return (
    <svg
      class="wastes-town-scene"
      viewBox="0 0 198 38"
      aria-hidden="true"
      shape-rendering="crispEdges"
    >
      <path fill={deep ? '#a97465' : suburbs ? '#6c777c' : '#87796b'} d="M0 0h198v38H0z" />
      <path fill="#efbc83" d="M32 5h6v2h2v4h-2v2h-6v-2h-2V7h2z" />
      <path
        fill="#565057"
        d={
          suburbs
            ? 'M0 21V12h16v7h5V9h9v10h15v-6h14v6h12v-9h13v7h19v-6h12v9h24v-9h7v8h52v13H0z'
            : 'm0 20 22-8 20 7 23-11 21 8 12-3 14 6 18-11 12 5 17-6 39 12v13H0z'
        }
      />
      <path fill="#393a3c" d="M0 25h28v-2h31v3h35v-9h35v4h40v-1h29v12H0z" />
      {site.services.workshop ? (
        <g>
          <path
            fill="#35383b"
            d="M74 10h5v12h-5z M70 4h20v2h3v6H68V6h2z M69 12h2v14h-2z M88 12h2v14h-2z"
          />
          <path fill="#bc8671" d="M70 6h20v2H70z M71 11h18v1H71z" />
          <path fill="#98664d" d="M103 19h35v12h-35z M101 17h39v3h-39z" />
          <path fill="#242c32" d="M109 22h21v9h-21z" />
          <path fill="#edc97f" d="M111 21h16v1h-16z" />
        </g>
      ) : (
        <g>
          <path fill="#48383b" d="M91 18h42v2H91z M94 20h2v11h-2z M129 20h2v11h-2z" />
          <path fill="#bf8057" d="m95 13 32 0 8 6H89z" />
          <path fill="#e0b888" d="M99 13h5l-3 6h-6z M113 13h5l2 6h-6z" />
          <path fill="#916754" d="M98 25h26v6H98z" />
        </g>
      )}
      {site.services.doc && <path fill="#a8d0af" d="M147 18h3v3h3v3h-3v3h-3v-3h-3v-3h3z" />}
      {site.services.codesmith && (
        <path fill="#94cfcb" d="M168 15h13v8h-13z M170 17v4h9v-4z" fill-rule="evenodd" />
      )}
      <path fill="#2c2b32" d="M0 31h198v7H0z" />
      <path fill="#795f55" d="M7 34h20v1H7z M81 35h23v1H81z M136 33h25v1h-25z M177 36h13v1h-13z" />
      <ParkedRig {...rig} />
    </svg>
  );
}
