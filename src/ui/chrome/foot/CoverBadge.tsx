import type { CoverMark } from '../../../render/foot/foot-cover.ts';

/**
 * A shield with what cover takes off a shot's roll (vendor/cwn-srd/ 2.4.5.2): all of it filled in
 * for heavy cover, and only its left half for light.
 */
export const CoverBadge = ({ of }: { of: CoverMark }) => (
  <span class={`foot-shield foot-shield-${of.heavy ? 'heavy' : 'light'}`} title={of.words}>
    <svg viewBox="0 0 12 12" shape-rendering="crispEdges" aria-hidden="true">
      <path
        fill="currentColor"
        fill-rule="evenodd"
        d={
          of.heavy
            ? 'M1 1h10v5h-1v2H9v1H8v1H7v1H5v-1H4V9H3V8H2V6H1z'
            : 'M1 1h10v5h-1v2H9v1H8v1H7v1H5v-1H4V9H3V8H2V6H1zM6 2v8h1V9h1V8h1V6h1V2z'
        }
      />
    </svg>
    {of.takes}
  </span>
);
