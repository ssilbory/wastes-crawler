import type { Site } from '../../data/schemas/overland-content.ts';
import { GrimcairnScene } from './GrimcairnScene.tsx';
import { RegionalScene } from './RegionalScene.tsx';
import { RubblegateScene } from './RubblegateScene.tsx';

/** The skyline stays in the title row while the party uses the town's services. */
export function TownSkyline({ town, region }: { town: Site; region: string }) {
  if (town.panorama === 'gatehouse') return <RubblegateScene />;
  if (town.panorama === 'cairns') return <GrimcairnScene />;
  if (town.panorama) return <RegionalScene scene={town.panorama} />;
  const village = town.size === 'village';
  const desert = region.startsWith('wastes-');
  const dusk = region === 'dark-lands';
  return (
    <svg class="town-skyline" viewBox="0 0 150 32" aria-hidden="true" shape-rendering="crispEdges">
      <path fill={desert ? '#d0a679' : dusk ? '#847381' : '#93a7a1'} d="M0 0h150v32H0z" />
      <path fill="#f0d5a0" d="M117 3h5v1h2v4h-2v2h-5V8h-2V5h2z" />
      <path
        fill={desert ? '#a17b66' : '#687d78'}
        d="m0 18 16-9 10 3 11-8 13 9 16-4 10 4 13-9 17 9 15-5 29 9v12H0z"
      />
      <path
        fill={desert ? '#7d6054' : '#495e59'}
        d="m0 20 20-5 15 4 12-3 12 3 25-7 13 5 18-4 16 4 19-4v16H0z"
      />
      {village ? (
        <g>
          <path fill="#ccab7e" d="M26 20h16v8H26z M55 19h21v9H55z M97 21h18v7H97z" />
          <path
            fill="#594740"
            d="m22 21 11-9 13 9z m29-1 14-11 15 11z m42 2 12-9 14 9z M70 11V7h3v7z"
          />
          <path fill="#826753" d="M28 21h2v7h-2z M57 20h2v8h-2z M68 20h2v8h-2z M107 22h2v6h-2z" />
          <path fill="#ffe0a0" d="M34 22h4v3h-4z M61 21h4v3h-4z M99 23h3v2h-3z" />
        </g>
      ) : (
        <g>
          <path
            fill="#a09880"
            d="M12 20h126v8H12z M47 10h13v18H47z M79 10h14v18H79z M59 15h21v13H59z"
          />
          <path
            fill="#565953"
            d="M12 20h35v2H12z M93 20h45v2H93z M48 11h2v17h-2z M79 11h3v17h-3z M64 28v-6l4-4h3l4 4v6z"
          />
          <path fill="#444b49" d="M52 14h2v4h-2z M85 14h2v4h-2z" />
          <path
            fill="#c7ae8b"
            d="M47 8h3v3h-3z M53 8h3v3h-3z M58 8h2v3h-2z M79 8h3v3h-3z M85 8h3v3h-3z M91 8h2v3h-2z"
          />
          <path fill="#725347" d="m21 19 8-8 10 8z m77 0 9-11 12 11z m17 0 7-7 8 7z" />
          <path fill="#e9bc77" d="M61 20h2v3h-2z M76 20h2v3h-2z" />
        </g>
      )}
      <path fill="#353e39" d="M0 28h150v4H0z" />
      <path fill="#a28b69" d={village ? 'm63 27 5 0 8 5H59z' : 'm68 27 6 0 13 5H63z'} />
    </svg>
  );
}
