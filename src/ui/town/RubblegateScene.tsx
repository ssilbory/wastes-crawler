import { Chimney, InnSign, Lamplight, Traveler } from './StreetLife.tsx';

// Rubblegate grew inside a fallen city's gatehouse (data/content/mission-givers.json).
function Valley() {
  return (
    <>
      <defs>
        <linearGradient id="rubble-sky" x2="0" y2="1">
          <stop stop-color="#67658b" />
          <stop offset=".26" stop-color="#ed9480" />
          <stop offset=".55" stop-color="#ffdc92" />
          <stop offset="1" stop-color="#ffb077" />
        </linearGradient>
        <radialGradient id="rubble-sun">
          <stop stop-color="#fff7bf" />
          <stop offset="1" stop-color="#ffc477" stop-opacity="0" />
        </radialGradient>
      </defs>
      <path fill="url(#rubble-sky)" d="M0 0h320v72H0z" />
      <circle cx="132" cy="21" r="39" fill="url(#rubble-sun)" />
      <path
        fill="#fff6c7"
        d="M128 12h8v1h2v2h2v3h1v6h-1v3h-2v2h-2v1h-8v-1h-2v-2h-2v-3h-1v-6h1v-3h2v-2h2z"
      />
      <path
        fill="#ac7483"
        d="M0 8h19V6h21V4h12v2h8v2h17v1H0z M68 4h21v1H68z M254 10h17V8h12V5h37v6h-66z"
      />
      <path
        fill="#ffcb97"
        d="M18 9h62v1H18z M58 12h43v1H58z M89 18h21v-2h7v2h9v1H89z M138 22h22v1h-22z M259 11h54v1h-54z"
      />
      <path
        fill="#59435a"
        d="M95 9h2v1h2V9h2v1h-1v1h-4v-1h-1z M105 5h2v1h1V5h2v1h-1v1h-3V6h-1z M106 12h2v1h2v-1h1v1h-1v1h-3v-1h-1z"
      />
      <path
        fill="#bd7774"
        d="m0 26 21-8 15 4 26-9 28 14 12-5 13 6 7-1 13 5 25-14 9 6 28 6 31 2 32-13 14 5 23-8 23 6v35H0z"
      />
      <path
        fill="#854f62"
        d="M0 34 37 18l31 12 17-4 21 9 13-5 30 9 16-8 19 8 25 3 44-14 14-1 21-6 32 3v31H0z"
      />
      <path
        fill="#564056"
        d="M0 39h70v-9h4v-8h3v6h2v-4h5v8h9v6h7v-4h6v4h9v-2h8v5h7v-3h5v-7h2v-3h2v6h4v6h10v-4h7v12H0z M261 35v-8h5v-5h4v-4h4v8h3v6h22v18h-38z"
      />
    </>
  );
}

function Gatehouse() {
  return (
    <>
      <defs>
        <pattern id="rubble-blocks" width="19" height="10" patternUnits="userSpaceOnUse">
          <path fill="#594957" d="M0 0h19v10H0z" />
          <path
            fill="#75616a"
            d="M0 0h9v4H0z M10 0h9v4h-9z M0 5h4v4H0z M5 5h10v4H5z M16 5h3v4h-3z"
          />
          <path fill="#947570" d="M0 0h7v1H0z M5 5h9v1H5z M12 1h2v1h-2z" />
        </pattern>
        <g id="rubble-lamp">
          <path fill="#281f32" d="M-3-1h6v2H2v5h-4V1h-1z" />
          <path fill="#ff9945" d="M-2 1h4v4h-4z" />
          <path fill="#fff6a6" d="M-1 1h2v3h-2z" />
        </g>
      </defs>
      {/* The far street and the recessed vault behind the broken masonry. */}
      <path fill="#372b41" d="M149 55V35h23V21h70v14h27v20z" />
      <path fill="#d38464" d="M191 55V43l8-8h8l8 8v12z" />
      <path fill="#ffd286" d="M197 53V42h12v11z" />
      <path fill="#8c5054" d="M193 54V44l4-4 5 4v10z M206 53v-8l5-3 4 3v8z" />
      <path fill="#fcca80" d="M197 46h2v2h-2z M208 47h1v2h-1z" />
      <path
        fill="url(#rubble-blocks)"
        d="M154 54V24h7V10h6v4h5V7h8v5h4v8h7v-3h6v4h7v-3h5v4h10V12h4V8h5v3h5v4h4v7h5v7h8v25h-32V40l-3-5-8-6h-8l-8 6-3 5v14z"
      />
      <path
        fill="#44384c"
        d="M175 13h5v4h4v5h4v8h-4v22h-9z M231 15h6v8h5v29h-11z M189 47V36l9-8h10l10 8v11h-3v-7l-8-8h-8l-8 8v7z"
      />
      <path
        fill="#cb9172"
        d="M161 10h6v2h-4v12h-2z M172 7h8v2h-6v5h-2z M184 20h7v1h-7z M191 17h6v2h-6z M219 12h4V8h5v2h-3v4h-4v9h-2z M154 24h7v2h-7z"
      />
      <path
        fill="#2c2538"
        d="M166 18h3v6h-3z M176 23h2v5h-2z M225 17h3v6h-3z M158 28h25v3h-25z M221 26h19v3h-19z"
      />
      <path
        fill="#b98771"
        d="M157 27h24v1h-24z M220 25h18v1h-18z M185 43v-6l4-5 3 3-3 4v4z M190 31l7-5 2 4-6 4z M200 25h7l-1 6h-5z M209 26l7 5-3 3-6-4z M217 32l4 5v6h-4v-4l-3-4z"
      />
      <path fill="#3a2634" d="M167 0h1v11h-1z M165 31h10v15l-5 6-5-6z M224 29h9v17l-5 5-4-5z" />
      <path
        fill="#a33240"
        d="M167 1h-10v1h-10l4 2-4 3h10V6h10z M166 31h8v14l-4 5-4-5z M225 29h7v16l-4 4-3-4z"
      />
      <path fill="#ffc067" d="M170 34l3 5-3 5-3-5z M228 33l3 5-3 5-2-5z" />
      <use href="#rubble-lamp" x="183" y="39" />
      <use href="#rubble-lamp" x="223" y="39" />
      <Lamplight x={183} y={42} />
      <Lamplight x={223} y={42} />
    </>
  );
}

function HighStreet() {
  return (
    <>
      <defs>
        <g id="rubble-house">
          <path fill="#3c2938" d="M0 29V13L13 0h25l14 15h-3v14z" />
          <path fill="#935349" d="M15 1h22l12 13H27z" />
          <path fill="#ce7652" d="M14 0h24v2H14z M21 4h10v1H21z M31 9h9v1h-9z M29 12h5v1h-5z" />
          <path fill="#63404a" d="M5 28V13l8-9 10 10v14z M27 16h19v12H27z M30-3h5v9h-5z" />
          <path
            fill="#b37558"
            d="M6 13l6-6v6z M15 7l6 6h-6z M6 16h5v5H6z M15 16h6v5h-6z M30-3h2v8h-2z"
          />
          <path
            fill="#291f32"
            d="M1 21h23v2H1z M11 12h4v17h-4z M3 13h20v2H3z M29-5h7v2h-7z M32 15h2v14h-2z M40 15h2v14h-2z"
          />
          <path
            fill="#ffd17c"
            d="M8 17h2v3H8z M16 17h2v3h-2z M28 18h2v3h-2z M35 18h3v3h-3z M43 18h2v3h-2z"
          />
        </g>
      </defs>
      <path fill="#453243" d="M0 51h320v21H0z" />
      <path fill="#9d6357" d="M201 51h6l30 21H141z" />
      <path fill="#d18a61" d="M202 51h4l9 10h-12l-6 3h-23z" />
      <path
        fill="#573842"
        d="M186 57h11v1h-11z M206 59h5v1h-5z M179 62h16v1h-16z M203 65h15v1h-15z M170 68h12v2h-12z M195 69h8v1h-8z"
      />
      <path
        fill="#efa667"
        d="M191 59h9v1h-9z M203 56h4v1h-4z M200 62h8v1h-8z M182 66h10v1h-10z M155 70h11v1h-11z"
      />
      <use href="#rubble-house" transform="translate(119 35) scale(.68)" />
      <use href="#rubble-house" transform="translate(269 32) scale(-.82 .82)" />
      <use href="#rubble-house" transform="translate(79 28) scale(1.1)" />
      <use href="#rubble-house" transform="translate(5 18) scale(1.54)" />
      <use href="#rubble-house" transform="translate(321 21) scale(-1.55 1.55)" />
      <Chimney x={55} y={10} />
      <Chimney x={115} y={23} />
      <Chimney x={271} y={13} />
      <path
        fill="#261e31"
        d="M0 58h123v-4h14v3h16v4h14l-27 11H0z M220 59h8v-3h11v3h21v-4h60v17h-67z"
      />
      <path
        fill="#644453"
        d="M141 54h8v-3h7v5h8v4h-23z M159 53h7v-5h6v5h8v3h-21z M226 54l4-5h7v3h6v4h-17z"
      />
      <path fill="#c5835c" d="M149 51h6v1h-6z M166 48h5v1h-5z M172 53h7v1h-7z M230 49h6v1h-6z" />
      <path
        fill="#241d30"
        d="M122 27h2v31h-2z M121 30h15v2h-15z M132 31h1v5h-1z M257 29h3v34h-3z M246 32h15v2h-15z M248 33h1v6h-1z"
      />
      <use href="#rubble-lamp" x="132" y="36" />
      <use href="#rubble-lamp" x="248" y="39" />
      <Lamplight x={132} y={39} />
      <Lamplight x={248} y={42} />
      <InnSign />
      <Traveler />
      {/* A striped awning, with a handcart pulled up at the right curb. */}
      <path fill="#2a1c2b" d="M267 46h45v4h-45z M269 49h2v15h-2z M307 49h2v15h-2z" />
      <path fill="#ac3f42" d="M266 47l7-9h32l7 9v3h-46z" />
      <path fill="#f5b76e" d="M276 38h5l-2 9v3h-7v-3z M286 38h6v12h-6z M297 38h5l4 9v3h-7v-3z" />
      <path fill="#733f3b" d="M269 56h40v6h-40z M238 56h21v7h-21z" />
      <path fill="#cc7951" d="M269 56h40v2h-40z M236 55h24v2h-24z M240 59h16v1h-16z" />
      <path fill="#2a1c2b" d="M225 59h19v2h-19z M246 59h7l2 2v5l-2 2h-7l-2-2v-5z" />
      <path
        fill="#b4714e"
        d="M247 60h5v1h-5z M245 62h1v3h-1z M253 62h1v3h-1z M247 66h5v1h-5z M248 62h3v3h-3z"
      />
    </>
  );
}

export function RubblegateScene() {
  return (
    <svg class="town-panorama" viewBox="0 0 320 72" aria-hidden="true" shape-rendering="crispEdges">
      <Valley />
      <Gatehouse />
      <HighStreet />
    </svg>
  );
}
