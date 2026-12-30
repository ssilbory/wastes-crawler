import { Lamplight, Pilgrim } from './StreetLife.tsx';

function HighPass() {
  return (
    <>
      <defs>
        <linearGradient id="cairn-sky" x2="0" y2="1">
          <stop stop-color="#283660" />
          <stop offset=".34" stop-color="#709ec0" />
          <stop offset=".61" stop-color="#c1e2d8" />
          <stop offset="1" stop-color="#677d9b" />
        </linearGradient>
        <radialGradient id="cairn-halo">
          <stop stop-color="#edffff" />
          <stop offset=".31" stop-color="#c0f5ff" stop-opacity=".58" />
          <stop offset="1" stop-color="#8ad5ff" stop-opacity="0" />
        </radialGradient>
      </defs>
      <path fill="url(#cairn-sky)" d="M0 0h320v72H0z" />
      <circle cx="157" cy="19" r="38" fill="url(#cairn-halo)" />
      <path
        fill="#edfef6"
        d="M154 11h6v1h2v2h2v2h1v6h-1v2h-2v2h-2v1h-6v-1h-2v-2h-2v-2h-1v-6h1v-2h2v-2h2z
        M98 11h1v1h-1z M142 4h1v1h-1z M184 12h1v1h-1z M239 7h1v1h-1z M291 5h1v1h-1z M88 6h1v1h-1z M117 15h1v1h-1z M259 15h1v1h-1z"
      />
      <path
        fill="#97c5d6"
        d="M103 22h20v-2h14v1h16v2h-50z M160 16h11v-1h9v2h-20z M219 19h19v-2h11v1h5v2h-35z"
      />
      <path
        fill="#6184a5"
        d="M0 22 19 12 47 23 67 17 79 20 93 15 108 28 120 24 139 34 152 30 160 36 185 24 213 36 249 21 262 27 288 14 320 31V60H0z"
      />
      <path
        fill="#40577d"
        d="M0 31 29 13 37 16 57 4 77 22 85 19 122 39 142 38 161 48 223 39 243 27 251 29 279 6 296 18 306 15 320 23V63H0z"
      />
      <path
        fill="#789eb8"
        d="M57 4 49 19 53 17 46 27 61 17 58 26 76 29 65 17 70 19z M279 6 266 26 276 20 272 30 286 18 287 23 296 18z M29 13 18 25 29 18 34 20z"
      />
      <path
        fill="#b8d6de"
        d="M57 4 46 11 51 10 49 15 56 10 60 15 60 11 67 14z M279 6 264 18 274 14 273 17 280 11 286 15z"
      />
      <path
        class="pass-mist"
        fill="#b7dce0"
        opacity=".56"
        d="M-23 28h61v-2h15v2h9v2h36v2H43v1H-23z M60 36h23v-2h25v2h17v1h20v2H60z M236 33h16v-2h21v-2h31v1h43v5H236z"
      />
      <path
        fill="#304663"
        d="M0 29 23 21 45 34 58 33 94 44 151 47 241 41 271 35 310 24 320 29V72H0z"
      />
    </>
  );
}

// The death-pilgrim's destination above the pass (data/content/quests.json).
function BurialCairns() {
  return (
    <>
      <defs>
        <g id="cairn-stones">
          <path
            fill="#172038"
            d="M-23 25v-4l3-2h4l-1-3 3-3h3l-1-3 2-2h4l-1-3 2-1h2V1l6-1 2 1v3h3l1 2-2 2h5l2 3-2 2h3l2 2-1 4h4l2 2v4z"
          />
          <path
            fill="#3b5066"
            d="M-3 1h7v3h-7z M-6 5h13l-1 3H-5z M-10 9h10l2 3h-13z M3 9h8l1 3H4z M-14 14h8v4h-10z M-4 13h10v5H-5z M8 14h7v4H7z M-20 20h9l-1 4h-10z M-9 19h8v5h-9z M1 19h12v5H0z M15 20h5l1 3h-7z"
          />
          <path
            fill="#60798a"
            d="M-5 5h5v2h-5z M-10 9h6l-3 3h-4z M-14 14h5l-2 4h-5z M-4 13h6v2h-6z M-20 20h6l-3 3h-5z M-9 19h7l-2 2h-6z"
          />
          <path
            fill="#a0c7cc"
            d="M-3 1h5v1h-5z M-6 5h8v1h-8z M-10 9h7v1h-7z M-14 14h6v1h-6z M-4 13h4v1h-4z M-20 20h5v1h-5z"
          />
        </g>
      </defs>
      <path fill="#25324b" d="M0 48h86l35-6 25-1 34-8h48l27 9h65v30H0z" />
      <path fill="#536579" d="M122 43l58-10h47l13 5-26-2h-23l-11 3h-14l-6 3z" />
      <use href="#cairn-stones" x="203" y="10" />
      <use href="#cairn-stones" transform="translate(163 25) scale(.5)" />
      <use href="#cairn-stones" transform="translate(239 28) scale(.45)" />
      <use href="#cairn-stones" transform="translate(142 32) scale(.35)" />
      <path fill="#141b2c" d="M193 36v-8h-2v-3h23v3h-2v8z" />
      <path fill="#57687a" d="M192 25h20v2h-20z M194 28h3v7h-3z M208 28h2v7h-2z" />
      <path fill="#9dc4cf" d="M192 25h16v1h-16z M194 28h1v5h-1z" />
      <path
        fill="#f7a55e"
        d="M189 32h1v3h-1z M191 33h1v2h-1z M214 32h1v3h-1z M217 33h1v2h-1z M169 36h1v2h-1z M233 38h1v2h-1z"
      />
    </>
  );
}

function Cottages() {
  return (
    <>
      <defs>
        <g id="cairn-pine">
          <path fill="#15233a" d="M0 0 4 10H2l5 7H4l5 8H5l6 8H2v6h-4v-7h-8l6-7h-4l5-7h-3l4-9h-2z" />
          <path fill="#27405a" d="M0 3v8l-2 1z M1 13l4 3H2v2l-3-2z M-2 21v2l-5 1z M3 25l6 7-6-3z" />
        </g>
        <g id="cairn-cottage">
          <path fill="#14192d" d="M0 19 15 2h12V-2h9v4h5l18 17h-5v13H4V19z" />
          <path fill="#42465a" d="M6 18 15 8l10 11v11H6z M29 21h23v10H29z M29 0h5v9h-5z" />
          <path fill="#292e43" d="M17 4h24l15 14H30z M6 20h18v2H6z M26 22h5v9h-5z" />
          <path fill="#704440" d="M11 30v-7h9v7z M31 28v-6h8v6z M42 28v-6h8v6z" />
          <path fill="#415771" d="M15 3h26l13 13H28z M5 16 15 4v3z" />
          <path
            fill="#6a8190"
            d="M29 0h2v4h-2z M15 3h26v2H15z M10 8h4v2h-4z M23 8h9v1h-9z M38 10h7v1h-7z M28 13h8v1h-8z M18 6h9v1h-9z M39 14h7v1h-7z M31 16h3v1h-3z M7 22h4v1H7z M20 28h4v1h-4z M38 25h4v1h-4z"
          />
          <path fill="#181828" d="M13 16h5v4h-5z M12 22h7v10h-7z M32 21h6v7h-6z M43 21h6v7h-6z" />
          <path fill="#ff9340" d="M13 23h5v8h-5z M33 22h4v5h-4z M44 22h4v5h-4z" />
          <path fill="#ffec97" d="M14 17h3v2h-3z M14 23h3v5h-3z M33 22h3v4h-3z M44 22h3v4h-3z" />
          <path fill="#70403b" d="M34 22h1v5h-1z M45 22h1v5h-1z M13 25h5v1h-5z" />
        </g>
      </defs>
      <use href="#cairn-pine" x="48" y="14" />
      <use href="#cairn-pine" transform="translate(104 22) scale(.78)" />
      <use href="#cairn-pine" transform="translate(115 28) scale(.67)" />
      <use href="#cairn-pine" x="312" y="8" />
      <use href="#cairn-cottage" transform="translate(86 30) scale(.56)" />
      <use href="#cairn-cottage" transform="translate(275 32) scale(.65)" />
      <use href="#cairn-cottage" transform="translate(166 30) scale(-.9 .9)" />
      <use href="#cairn-cottage" transform="translate(45 25) scale(1.1)" />
      <use href="#cairn-cottage" transform="translate(-28 13) scale(1.45)" />
      <use href="#cairn-cottage" transform="translate(264 18) scale(1.4)" />
      <path fill="#fdaf62" d="M272 49h4v2h-4z M282 57h6v1h-6z M148 51h7v1h-7z" />
      <path
        fill="#14192d"
        d="M0 55h118v-3h18v4h15v-4h16v5h16v15H0z M214 72V56h14v-4h16v3h25v3h18v-3h33v17z"
      />
    </>
  );
}

function Lantern({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path fill="#131627" d="M-1 13V4h-3v-6h-1v-1l5-3 5 3v1H3v6H1v9z" />
      <path fill="#ffa848" d="M-2-2h4v5h-4z" />
      <Lamplight x={0} y={0} />
    </g>
  );
}

function Stair() {
  return (
    <>
      <path fill="#161d30" d="M193 35h19l37 37H134z" />
      <path fill="#46536a" d="M198 35h10l25 37h-80z" />
      <path
        fill="#21283b"
        d="M189 37h28v1h-28z M184 40h35v1h-35z M182 43h37v2h-37z M171 47h51v2h-51z M166 52h59v2h-59z M160 58h68v3h-68z M153 66h81v4h-81z"
      />
      <path
        fill="#94a5ac"
        d="M196 36h13v1h-13z M193 39h18v1h-18z M189 42h24v1h-24z M184 46h16v1h-16z M202 46h14v1h-14z M178 51h41v1h-41z M171 56h21v2h-21z M194 56h29v2h-29z M161 64h48v2h-48z M211 64h18v2h-18z"
      />
      <path
        fill="#8b5546"
        d="M188 45h8l-5 4h-13z M209 45h6l6 4h-9z M157 63h25l-15 9h-28z M222 63h18l16 9h-27z"
      />
      <path
        fill="#ffc36b"
        d="M184 46h10v1h-10z M210 46h6v1h-6z M161 64h20v2h-20z M222 64h10v2h-10z"
      />
      <path
        fill="#34394d"
        d="M138 63v-6h13v-3h11v9z M228 63v-8h13v3h21v5z M266 67v-6h19v-3h16v9z"
      />
      <path
        fill="#6b6270"
        d="M138 57h11v1h-11z M151 54h11v2h-11z M228 55h13v2h-13z M243 58h18v1h-18z M267 61h14v1h-14z"
      />
      <path
        fill="#14192d"
        d="M172 60h4v1h-4z M195 62h6v1h-6z M185 54h3v2h-3z M211 57h8v1h-8z M208 53h2v1h-2z M214 62h3v1h-3z M180 65h5v1h-5z M189 68h8v1h-8z M188 50h4v1h-4z"
      />
      <path
        fill="#dd8c4c"
        d="M166 60h10v1h-10z M221 60h7v1h-7z M175 56h5v1h-5z M222 56h3v1h-3z M173 67h6v1h-6z M178 63h6v1h-6z M214 63h6v1h-6z"
      />
      <Lantern x={183} y={38} scale={0.55} />
      <Lantern x={218} y={38} scale={0.55} />
      <Lantern x={167} y={49} />
      <Lantern x={229} y={49} />
    </>
  );
}

export function GrimcairnScene() {
  return (
    <svg
      class="town-panorama grimcairn"
      viewBox="0 0 320 72"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      shape-rendering="crispEdges"
    >
      <HighPass />
      <g transform="translate(14 0)">
        <BurialCairns />
      </g>
      <Cottages />
      <g transform="translate(14 0)">
        <Stair />
        <Pilgrim />
      </g>
    </svg>
  );
}
