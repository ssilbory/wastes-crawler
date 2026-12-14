import { ParkedRig, type ParkedRigProps } from './ParkedRig.tsx';
import './settlements.css';

function DeadArcology() {
  return (
    <>
      <defs>
        <linearGradient id="haven-sky" x2="0" y2="1">
          <stop stop-color="#191d46" />
          <stop offset=".28" stop-color="#7957a1" />
          <stop offset=".58" stop-color="#ee8caa" />
          <stop offset="1" stop-color="#ffd690" />
        </linearGradient>
        <radialGradient id="haven-halo">
          <stop stop-color="#d9fffb" />
          <stop offset="1" stop-color="#98fbf4" stop-opacity="0" />
        </radialGradient>
        <pattern id="haven-windows" patternUnits="userSpaceOnUse" width="9" height="6">
          <path fill="#40375d" d="M0 0h9v6H0z" />
          <path fill="#2a2a50" d="M0 1h6v3H0z" />
          <path fill="#655483" d="M1 4h5v1H1z" />
        </pattern>
      </defs>
      <path fill="url(#haven-sky)" d="M0 0h320v72H0z" />
      <path
        fill="#d1e9ff"
        d="M22 6h1v1h-1z M65 11h1v1h-1z M83 4h1v1h-1z M119 8h1v1h-1z M154 14h1v1h-1z M132 4h1v1h-1z M241 3h1v1h-1z M251 13h1v1h-1z M274 6h1v1h-1z M302 11h1v1h-1z M95 9h1v1h-1z"
      />
      <circle fill="url(#haven-halo)" opacity=".55" cx="99" cy="20" r="32" />
      <path
        fill="#edffed"
        d="M94 8h10v2h3v2h2v3h2v10h-2v3h-2v2h-3v2H94v-2h-3v-2h-2v-3h-2V15h2v-3h2v-2h3z"
      />
      <path fill="#c1e6df" d="M90 17h3v-4h6v2h-3v4h-6z M103 23h5v3h-5z M99 27h3v2h-3z" />
      <path
        fill="#bb7cb0"
        d="M0 14h32v-2h22v3H0z M58 21h28v-1h8v2H58z M101 25h38v1h-38z M246 16h15v-2h27v3h-42z M291 9h29v1h-29z"
      />
      <path
        fill="#694475"
        d="M0 26h19v-6h12v5h21v7h23v-8h2v5h4v-2h9v6h16V19h5v3h3v14h15v-6h8v5h10v-8h7v5h13v-9h15v14h61V24h8v12h6V22h6v-4h3v7h8v4h32V18h14v33H0z"
      />
      {/* Broken terraces and a torn skybridge above the refuge. */}
      <path
        fill="#29284d"
        d="M127 30h30v-4h9v-8h9v-7h9V4h6V0h17v5h-4v6h-6v5h12v-5h5V4h3V0h15v7h6v9h6v6h7v9h10v14H141V34h-14z"
      />
      <path
        fill="url(#haven-windows)"
        d="M153 32h15V20h9v-7h9V6h5V0h10v6h-5v7h-4v6h20v-6h5V8h3V0h5v13h6v6h6v6h9v13h-93z"
      />
      <path
        fill="#8b6793"
        d="M128 30h29v-3h12v1h-10v4h-31z M166 18h9v-7h9V4h6v1h-4v7h-9v7h-11z M189 0h2v4h-2z M197 16h12v1h-12z M215 6h2v5h-2z"
      />
      <path
        fill="#1d2141"
        d="M182 21h2v12h-2z M186 21h12v2h-12z M205 23h6v8h-6z M224 18h3v12h-3z M228 5h4v23h-4z M149 33h4v13h-4z M103 30h17v3h-17z"
      />
      <path
        fill="#242442"
        d="M193 5h7v3h-4v9h-1V9h-2z M217 8h7v3h-3v5h-1v-4h-3z M236 16h6v2h-2v10h-1v-9h-3z"
      />
      <path fill="none" stroke="#26273f" d="M197 5Q207 26 218 4 M113 31q7 15 19 0" />
    </>
  );
}

function Sanctuary() {
  return (
    <>
      <defs>
        <g id="haven-lantern">
          <path fill="#24182e" d="M-3-2h6v7h-6z M-1 5h2v2h-2z" />
          <path fill="#fa7b41" d="M-2-1h4v5h-4z" />
          <path fill="#fff1a0" d="M-1-1h2v4h-2z" />
          <circle fill="#ffb14c" opacity=".18" r="6" />
        </g>
      </defs>
      <path
        fill="#161d34"
        d="M0 20h44v6h16v10h26v2h23v4h55v-5h12v-7h13v-3h20v7h26v-7h30v-5h12v-6h19v11h24v45H0z"
      />
      <path
        fill="#3c344f"
        d="M0 29h41v22H0z M51 38h24v11H51z M169 41h33v13h-33z M266 30h54v24h-54z"
      />
      <path
        fill="#a74b63"
        d="M0 18h27l21 10H0z M52 37l14-15 15 15z M165 42l19-13 23 13z M265 32l18-13 37 9v4z"
      />
      <path
        fill="#fb9864"
        d="M0 18h28l18 9h-5l-15-7H0z M52 36l14-14 2 2-13 12z M166 40l18-12 2 2-15 10z M265 31l18-13 3 1-17 12z"
      />
      <path
        fill="#1a1830"
        d="M8 34h26v17H8z M56 39h18v11H56z M173 44h22v12h-22z M269 34h46v20h-46z"
      />
      <path
        fill="#ffb35e"
        d="M11 35h5v8h-5z M17 35h5v8h-5z M25 35h5v8h-5z M59 40h5v5h-5z M67 40h5v5h-5z M175 45h9v4h-9z M186 45h6v4h-6z M271 36h30v1h-30z M303 39h6v7h-6z"
      />
      <path fill="#643448" d="M266 50h45v5h-45z M291 46h6v5h-6z M276 48h12v2h-12z" />
      <path
        fill="#80efce"
        d="M17 22h5v4h4v5h-4v4h-5v-4h-4v-5h4z M276 39h12v8h-12z M290 40h5v2h-5z M290 43h2v2h-2z"
      />
      <path fill="#254355" d="M277 40h10v6h-10z" />
      <path fill="#7feaea" d="M278 41h1v1h1v1h-1v1h-1z M282 44h3v1h-3z" />
      {/* Floodlit path under a patched concrete arch. */}
      <path fill="#2c2946" d="M194 57V35l15-13h31l16 13v22z" />
      <path fill="#a64d66" d="M205 56V38l10-10h20l10 10v18z" />
      <path fill="#f28d64" d="M212 56V39l6-7h13l7 7v17z" />
      <path fill="#ffe6a1" d="M218 54V41l4-4h5l4 4v13z" />
      <path fill="#53304c" d="M205 55V42h5v-5h4v7h6v11z M230 55V43h5v-4h5v6h4v10z" />
      <path
        fill="#705071"
        d="M196 34l12-11h6l-6 5h-3l-5 6z M202 36h2v6h-2z M237 26h2l11 9h-4z M245 45h5v2h-5z"
      />
      <path fill="#ffe68a" d="M211 40h2v2h-2z M215 46h2v2h-2z M233 45h2v3h-2z" />
      <path fill="#251f39" d="M223 44h2v3h1v3h1v3h-6v-4h1v-3h1z M227 48h2v4h-2z" />
      <path
        fill="#191a34"
        d="M198 55V35h4v20z M246 36h5v19h-5z M205 26h38v3h-38z M260 16h2v41h-2z M44 8h2v42h-2z M165 21h2v29h-2z"
      />
      <path
        stroke="#161a32"
        fill="none"
        d="M0 5Q28 21 45 10Q111 47 166 23Q213 39 261 18Q287 31 320 8"
      />
      <g class="haven-lanterns">
        <use href="#haven-lantern" x="32" y="16" />
        <use href="#haven-lantern" x="57" y="18" />
        <use href="#haven-lantern" x="80" y="26" />
        <use href="#haven-lantern" x="123" y="31" />
        <use href="#haven-lantern" x="157" y="28" />
        <use href="#haven-lantern" x="186" y="30" />
        <use href="#haven-lantern" x="225" y="31" />
        <use href="#haven-lantern" x="253" y="23" />
        <use href="#haven-lantern" x="302" y="20" />
      </g>
      <path fill="#302640" d="M0 54h320v18H0z" />
      <path fill="#86435f" d="M214 53h22l49 19H166z" />
      <path
        fill="#e98165"
        d="M221 53h7l16 7h-31z M207 62h17v1h-17z M222 66h28v1h-28z M201 69h14v1h-14z"
      />
      <path fill="#ffc07b" d="M223 53h4l3 5h-12z M215 59h13v1h-13z M222 64h9v1h-9z" />
      <path
        fill="#151a31"
        d="M0 46h57v6h26v9h12v11H0z M92 56h80v3H92z M262 65h12v-5h18v-3h28v15h-58z"
      />
      <path
        fill="#573854"
        d="M174 56h14v2h-14z M155 62h27v1h-27z M254 57h15v2h-15z M274 54h22v1h-22z"
      />
      <path
        fill="#141b32"
        d="M251 63h7v-8h4v6h3v-4h4v9h-12z M280 62v-5h3v-7h3v5h4v6z M304 62v-5h4v-5h2v5h8v4z"
      />
      <path
        fill="#326060"
        d="M256 57h4v5h-2z M261 55h3v4h-3z M266 57h4l-3 5h-3z M278 56h5v3h-3z M283 52h2v4h-2z M286 56l4-4h3l-4 5z M309 55h5l-4 5h-2z"
      />
      <path fill="#85c1a1" d="M261 55h2v2h-2z M266 57h3v1h-3z M289 53h2v2h-2z M309 55h3v1h-3z" />
      <path
        fill="#514062"
        d="M116 62h28v1h-28z M137 67h14v1h-14z M169 65h5v1h-5z M181 59h8v1h-8z M276 65h13v1h-13z"
      />
    </>
  );
}

function Wisps() {
  return (
    <g class="haven-wisp">
      {[
        [42, 39],
        [91, 34],
        [179, 19],
        [210, 44],
        [242, 13],
        [260, 46],
        [312, 26],
      ].map(([x, y], i) => (
        <g transform={`translate(${x} ${y})`}>
          <g class="haven-spark" style={{ animationDelay: `-${i * 0.7}s` }}>
            <circle fill="url(#haven-halo)" opacity=".58" r="7" />
            <path fill="#71ffe8" d="M-3 0h6v1h-6z M-1-2h2v5h-2z" />
            <path fill="#fff" d="M0-1h1v3h-1z" />
          </g>
        </g>
      ))}
    </g>
  );
}

export function LastHavenScene(rig: ParkedRigProps) {
  return (
    <svg class="town-panorama" viewBox="0 0 320 72" aria-hidden="true" shape-rendering="crispEdges">
      <DeadArcology />
      <Sanctuary />
      <ParkedRig {...rig} panorama />
      <Wisps />
    </svg>
  );
}
