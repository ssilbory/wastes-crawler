import { noise } from '../../render/pixel/texel.ts';
import type { WastesCell } from '../../render/wastes-view.ts';

// One ground colour and a relief drawing for each authored map glyph.
const GROUND: Record<string, string> = {
  p: '#ac844f',
  d: '#d38a51',
  u: '#e9ac5f',
  a: '#e0c9a6',
  b: '#b35b3f',
  S: '#877270',
  h: '#896052',
  s: '#657448',
  L: '#366661',
  M: '#525460',
};

export function TerrainDefs() {
  return (
    <defs>
      <g id="wc-p">
        <path fill="#805938" d="M-9 3h10v2h-10zM4-4h6v1H4z" />
        <path fill="#52502e" d="M-8 3v-4h2v2h1v-5h2v5h2v-2h1v4zM5-4v-4h1v2h2v-3h1v5z" />
        <path fill="#dfbd6d" d="M-9-2h2v2h-2zM-6-5h2v3h-2zM3 7h4v1H3zM6-8h2v2H6z" />
      </g>
      <g id="wc-d">
        <path fill="#ad603a" d="M-12 2h8V1H2v2h-14zM1-4h9v1H1zM4 6h7v1H4z" />
        <path fill="#f6b76b" d="M-10 0h5v1h-5zM-3-6h9v1h-9zM0 4h8v1H0z" />
        <path fill="#875136" d="M-8-7h2v2h-2zM7 0h2v1H7zM-3 6h2v1h-2z" />
      </g>
      <g id="wc-p-alt">
        <path fill="#785339" d="M-11 5h12v1h-12zM2-2h8v2H2zM-5-7h5v1h-5z" />
        <path fill="#493f2d" d="M-6 5v-8h2v3h2v-2h1v4h-3v3zM5-2V-6h1v2h2v-4h1v6z" />
        <path fill="#ceaf5e" d="M-8-5h3v2h-3zM-4-4h3v1h-3zM4 6h5v1H4z" />
      </g>
      <g id="wc-d-alt">
        <path fill="#b36a40" d="M-10 3h19v2H-10zM4-5h7v1H4z" />
        <path fill="#804436" d="M-7 3l3-6h4l2 6zM4 3V1h3l2 2z" />
        <path fill="#f8b46b" d="M-7 2l3-6h4l-3 2zM-2 7h8v1h-8zM4 0h3v1H4z" />
      </g>
      <g id="wc-u">
        <path fill="#bc6842" d="M-11 0L0-7l8 6H0zM-8 7L4-1l8 6H4z" />
        <path fill="#ffdc88" d="M-12 0L0-8l-4 6zM-9 7L4-2 0 4zM3 8h6v1H3z" />
      </g>
      <g id="wc-a" fill="none">
        <path
          stroke="#b09280"
          d="M-12-4l6 3 5-5-1-4M-6-1l2 6-3 5M-4 5l7-2 4-6-8-3M7-3l5 2M3 3l5 5"
        />
        <path stroke="#fff1d1" d="M-5-1l4-4 6 2M-3 4l5-2 3-4M-5 6l-2 3" />
      </g>
      <g id="wc-b">
        <path fill="#793936" d="M-13 6l4-5 1-6h6l2 7h2l2-11h5l1 10 3 5z" />
        <path fill="#dd7848" d="M-12 5l4-6 1-4h3l-1 7zM0 5l4-8 1-6h2L6 1z" />
        <path fill="#ffc079" d="M-9-6h7v2h-7zM4-10h5v2H4zM-7 0h4v1h-4zM4-5h4v1H4z" />
      </g>
      <g id="wc-S">
        <path fill="#51464b" d="M-11 5V-6h4v3h3v6h2V-9h3v2h4v9h1v-4h4v7h3v2H-5V5z" />
        <path fill="#c39679" d="M-11-6h2v9h-2zM-2-9h2V4h-2zM1-7h4v1H1zM6-2h2v6H6zM-7 8h3v1h-3z" />
        <path fill="#2b333a" d="M-7-2h2v2h-2zM1-5h2v2H1zM1-1h2v2H1zM-8 3h5v2h-5z" />
      </g>
      <g id="wc-S-alt">
        <path fill="#59494c" d="M-12 4h2V0l5-5 5 4v3h2v-9h3v4h4v6h3v3h-24z" />
        <path fill="#cf9474" d="M-11 0l6-6 2 3-2-1-4 4zM-10 1h2v3h-2zM2-7h2v10H2zM5-3h4v1H5z" />
        <path fill="#34323a" d="M-6 0h3v4h-3zM5 0h2v2H5zM-1 7h6v1h-6z" />
      </g>
      <g id="wc-h">
        <path fill="#563e40" d="M-13 4l7-11 4 4 3-4 4 7 3-2 5 7z" />
        <path fill="#c6845e" d="M-13 4l7-11-1 7zM-6 6L1-7 0 1zM4 6l4-8 1 4z" />
        <path fill="#e9ac76" d="M-9-4l3-3-1 3zM-2-3l3-4-1 4z" />
      </g>
      <g id="wc-s">
        <path fill="#344f42" d="M-12 3h10V1H8v3h-9v2h-11zM-7-7h11v2H-7z" />
        <path fill="#bbca66" d="M-9 3h6v1h-6zM0 1h7v1H0zM-7-7h5v1h-5z" />
        <path fill="#323f37" d="M-6 2l-3-5h2l2 3v-4h1v6zM5-1v-6h1v4l3-2-2 4z" />
      </g>
      <g id="wc-L">
        <path fill="#244d50" d="M-10-3h7v-2h11v3H-2v1h-8zM-4 4h14v2H-4z" />
        <path fill="#86bb89" d="M-11-4h7v1h-7zM-3-6h7v1h-7zM-5 3h9v1h-9zM6 1h3v1H6z" />
        <path fill="#c9da6a" d="M-8 5h2v2h-2zM6-8h2v2H6z" />
      </g>
      <g id="wc-M">
        <path fill="#292e3a" d="M-6-15h12v30H-6zM-9-7H9V7H-9z" />
        <path fill="#80818a" d="M-6-15h4v30H-6zM-8-6H7V5H-8z" />
        <path fill="#444854" d="M-4-4h11v9H-4zM-5 8h3v2h-3zM-5-10h3v2h-3z" />
        <path fill="#d6b899" d="M-8-6H6v2H-8zM-8-4h2v8h-2z" />
        <path fill="#ff7354" d="M-2-2h2v2h-2zM2-2h2v2H2z" />
      </g>
    </defs>
  );
}

export function Terrain({ cell: c, glyph }: { glyph: string | null; cell?: WastesCell }) {
  if (!glyph) return null;
  const wall = glyph === 'M';
  const n = (i: number) => noise(i, c?.col ?? 0, c?.row ?? 0);
  const dx = wall ? 0 : Math.round(n(1) * 6 - 3);
  const dy = wall ? 0 : Math.round(n(2) * 6 - 3);
  const scale = wall ? 1 : 0.72 + n(3) * 0.32;
  const alternate = c && ['S', 'd', 'p'].includes(glyph) && n(7) < 0.35;
  return (
    <g transform={c ? `translate(${c.cx} ${c.cy})` : undefined}>
      <path
        fill={GROUND[glyph] ?? GROUND.d}
        d="M-18 0l9-15.6H9L18 0 9 15.6H-9z"
        stroke="#462b30"
        stroke-width=".55"
      />
      <path
        fill={n(4) > 0.5 ? '#ffdb9d' : '#4b2634'}
        opacity={n(5) * 0.13}
        d="M-17 0l9-15H8L17 0 8 15H-8z"
      />
      <path fill="#482429" opacity=".23" d="M-16 2l8 12H8l8-12-7 13.5H-9z" />
      {!c?.site && !c?.road && (
        <use
          href={`#wc-${glyph}${alternate ? '-alt' : ''}`}
          transform={`translate(${dx} ${dy}) scale(${n(6) > 0.5 ? scale : -scale} ${scale})`}
        />
      )}
    </g>
  );
}
