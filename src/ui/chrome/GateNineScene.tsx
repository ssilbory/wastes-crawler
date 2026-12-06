import { ParkedRig, type ParkedRigProps } from './ParkedRig.tsx';

/** A shallow frieze in the town heading. The vehicle faces the fuel pumps. */
export function GateNineScene(props: ParkedRigProps) {
  return (
    <svg
      class="wastes-town-scene"
      viewBox="0 0 198 38"
      aria-hidden="true"
      shape-rendering="crispEdges"
    >
      <defs>
        <pattern id="gate-nine-wall" width="10" height="12" patternUnits="userSpaceOnUse">
          <rect width="10" height="12" fill="#54464a" />
          <path d="M0 0h1v12H0z M6 0h1v12H6z" fill="#373439" />
          <path d="M2 1h1v7H2z M7 0h2v2H7z" fill="#836451" />
        </pattern>
        <linearGradient id="gate-nine-sky">
          <stop stop-color="#292833" />
          <stop offset=".6" stop-color="#9a6859" />
          <stop offset="1" stop-color="#594758" />
        </linearGradient>
      </defs>
      <path fill="url(#gate-nine-sky)" d="M0 0h198v38H0z" />
      <path fill="#efac73" d="M81 4h6v1h2v5h-2v1h-6v-1h-2V5h2z" />
      <path fill="#59434b" d="m0 19 24-7 14 3 17-7 15 6 24-4 11 5 14-3 17 5 25-8 16 7 21-4v19H0z" />
      <path
        fill="url(#gate-nine-wall)"
        d="M0 21h17v-3h22v2h30v-2h29v14H0z M125 17h21v3h52v12h-73z"
      />
      <path fill="#292d35" d="M94 32V8h36v24h-5V15H99v17z M91 6h42v3H91z" />
      <path fill="#bc8460" d="M94 7h36v1H94z M95 15h1v15h-1z M126 15h1v15h-1z" />
      <path fill="#f9d48b" d="M97 10h6v2h-6z M122 10h6v2h-6z" />
      <path fill="#ffc881" opacity=".2" d="m98 12-9 19h18l-5-19z m25 0-7 19h19l-9-19z" />
      <path fill="#222931" d="M146 10h44v4h-3v17h-2V14h-33v17h-2V14h-4z" />
      <path fill="#cc8061" d="M145 9h46v2h-46z" />
      <path fill="#ffdb91" d="M153 14h10v1h-10z M173 14h10v1h-10z" />
      <path fill="#915847" d="M161 23h5v8h-5z M175 23h5v8h-5z" />
      <path fill="#a9d3bb" d="M162 24h3v2h-3z M176 24h3v2h-3z" />
      <path fill="#292830" d="M0 31h198v7H0z" />
      <path fill="#76594e" d="M8 34h21v1H8z M67 35h13v1H67z M114 33h22v1h-22z M154 35h33v1h-33z" />
      <ParkedRig {...props} />
    </svg>
  );
}
