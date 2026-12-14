import { ParkedRig, type ParkedRigProps } from './ParkedRig.tsx';
import './settlements.css';

function DryValley() {
  return (
    <>
      <defs>
        <linearGradient id="rustwater-sky" x2="0" y2="1">
          <stop stop-color="#468598" />
          <stop offset=".28" stop-color="#e6c28d" />
          <stop offset=".54" stop-color="#ffba62" />
          <stop offset="1" stop-color="#df704c" />
        </linearGradient>
        <radialGradient id="rustwater-haze">
          <stop stop-color="#fff8bd" />
          <stop offset="1" stop-color="#ffcc66" stop-opacity="0" />
        </radialGradient>
      </defs>
      <path fill="url(#rustwater-sky)" d="M0 0h320v72H0z" />
      <circle fill="url(#rustwater-haze)" cx="163" cy="22" r="38" />
      <path
        fill="#fff7c3"
        d="M158 10h10v2h3v2h2v3h2v10h-2v3h-2v2h-3v2h-10v-2h-3v-2h-2v-3h-2V17h2v-3h2v-2h3z"
      />
      <path
        fill="#ffe0a2"
        d="M0 10h11V8h16v3H0z M63 6h23V4h32v1h7v2H63z M112 9h32v1h-32z M266 7h32V5h22v4h-54z"
      />
      <path fill="#ffce75" d="M97 19h44v-1h15v2H97z M167 23h43v2h-43z M60 15h22v1H60z" />
      <path
        fill="#b66351"
        d="M0 14h13l4 10 13 7 24-2 10-5h9l5-9h20l2 7 4 2h9l8 8h13l8-4h8l7 5h20l9-4 7-8h7v5h26l11 3 16-10h13l3-8h23l5 12 23 3v30H0z"
      />
      <path
        fill="#e58b55"
        d="M78 15h20v2H84l-3 6h-4z M91 18h3v9h-3z M266 19l3-8h23v2h-18l-3 6z M254 19h10v2h-10z M193 21h7v2h-7z"
      />
      <path
        fill="#80484a"
        d="M0 28l22 6h24l23-6h26l30 10h46l22-6h23l25-3 30 2 13-13h6l5 9 25 4v24H0z"
      />
      <path
        fill="#4b363e"
        d="M0 36h20v-6h8v6h24v-3h8v4h25v-4h12v4h12v4h30v-2h7v4h14v-5h16v-3h17v3h38v-4h18v-9h6v10h65v20H0z"
      />
      <path
        fill="none"
        stroke="#402f37"
        d="M-5 17Q15 27 45 23Q70 35 111 21Q160 44 207 26 M110 21Q160 50 207 27"
      />
      <path fill="#392c39" d="M110 17h2v28h-2z M105 20h12v2h-12z M107 18h1v2h-1z M114 18h1v2h-1z" />
    </>
  );
}

function WindPump() {
  return (
    <g transform="translate(45 19)">
      <path
        fill="none"
        stroke="#2b2935"
        stroke-width="2"
        d="M-7 32 0 0l7 32 M-5 24l8-7h-6l8 7z M-6 31l11-7"
      />
      <path fill="#302433" d="M-22-1H0v2h-22z M-27-5l9 2v6l-9 2z" />
      <path fill="#ce5939" d="M-26-4l7 2v4l-7 2z" />
      <g class="rustwater-rotor">
        <circle fill="none" stroke="#47303a" r="11" />
        {Array.from({ length: 12 }, (_, i) => (
          <g transform={`rotate(${i * 30})`}>
            <path fill="#302736" d="M0 0v-6l-3-9 6-1v9L1 0z" />
            <path fill={i % 3 ? '#e0ac69' : '#da5936'} d="M-2-14l4-1v7H0z" />
          </g>
        ))}
      </g>
      <path fill="#372533" d="M-3-2h6v5h-6z" />
      <path fill="#ffcf76" d="M-1-1h2v2h-2z" />
    </g>
  );
}

function WaterTower() {
  return (
    <g transform="translate(213 0)">
      <path
        stroke="#2b2730"
        stroke-width="3"
        fill="none"
        d="M-16 54l6-29h20l6 29 M-12 31l25 16 M12 31l-25 16"
      />
      <path
        fill="#392c36"
        d="M-21 10l18-7h6l18 7v17l-6 5h-30l-6-5z M-23 26h46v3h-46z M-2 30h5v16h-5z"
      />
      <path fill="#b25136" d="M-19 10l16-6h6l16 6z M-19 12h38v14h-38z" />
      <path fill="#fa9551" d="M-19 10l16-6h5l-8 6z M-19 12h7v14h-7z M-9 12h3v14h-3z" />
      <path fill="#67353b" d="M7 12h12v14H7z M2 13h2v12H2z" />
      <path fill="#447275" d="M-19 15h38v8h-38z" />
      <path fill="#90c1a2" d="M-19 15h13v8h-13z M-4 15h2v8h-2z" />
      <path fill="#ffefb3" d="M-4 13l5 7v2l-2 2h-6l-2-2v-2z" />
      <path fill="#75383a" d="M-17 13h2v5h-2z M-10 20h2v7h-2z M6 14h2v7H6z M11 21h4v4h-4z" />
      <path fill="#ffc270" d="M-22 26h31v1h-31z M-19 11h19v1h-19z" />
      <path
        fill="none"
        stroke="#2b2533"
        d="M-23 27v-6h46v6 M-16 21v6 M-8 21v6 M0 21v6 M8 21v6 M16 21v6 M21 51V12h5v39"
      />
      {Array.from({ length: 10 }, (_, i) => (
        <path stroke="#352634" d={`M21 ${14 + i * 4}h5`} />
      ))}
    </g>
  );
}

function RepairYard() {
  return (
    <>
      <path fill="#392a34" d="M0 29h23v4h9v17h34V33l15-9 21 9v21H0z M238 53V31l21-11h61v33z" />
      <path fill="#586765" d="M0 31h21v18H0z M68 35h31v15H68z M244 33h76v19h-76z" />
      <path
        fill="#df7541"
        d="M0 30h22v2H0z M63 34l18-11 23 10-2 3-21-10-17 10z M236 31l22-12h62v4h-59l-20 11z"
      />
      <path fill="#ffb861" d="M239 30l19-11h62v2h-61z M0 30h21v1H0z M80 24h3l20 9v1z" />
      <path fill="#2b2835" d="M4 49V34h12v15z M16 36h3v2h2v8h-5v-1h4v-6h-2v2h-2z" />
      <path fill="#c54b31" d="M5 35h10v13H5z" />
      <path fill="#ffe694" d="M6 36h8v4H6z M5 42h10v1H5z" />
      <path fill="#7c413c" d="M7 37h4v2H7z M12 37h1v2h-1z M7 44h5v2H7z" />
      <path
        fill="#242635"
        d="M70 38h9v12h-9z M82 37h15v9H82z M249 36h32v17h-32z M290 35h23v17h-23z M265 23h48v8h-48z"
      />
      <path fill="#9df7bc" d="M80 28h3v3h3v3h-3v3h-3v-3h-3v-3h3z M83 38h6v3h-6z M90 38h6v3h-6z" />
      <path
        fill="#fabb64"
        d="M251 36h27v1h-27z M292 35h18v1h-18z M268 25h8v4h-8z M279 25h5v4h-5z M306 25h4v4h-4z"
      />
      <path fill="#883f37" d="M250 46h5l5-5h10l5 5h4v4h-29z M294 42h12v10h-12z" />
      <path fill="#b4cfab" d="M261 42h7v3h-10z M269 42h1l3 3h-4z M294 43h12v1h-12z" />
      <path
        fill="#171e2b"
        d="M254 48h5v5h-5z M271 48h5v5h-5z M246 32h2v22h-2z M282 32h3v22h-3z M315 32h3v22h-3z"
      />
      <path fill="#26313b" d="M282 52v-5h-4v-4h-2v-5h5v4h3l4 4v6z" />
      <path fill="#ff9751" d="M275 38h6v1h-6z M281 42h3l4 4h-2z" />
      <path fill="#9ecbc5" d="M276 40h3v1h-3z M276 44h4v1h-4z" />
      <g class="rustwater-sparks" transform="translate(274 46)">
        <path fill="#8af4ff" d="M-2-1h4v2h-4z M-1-3h2v5h-2z" />
        <path fill="#fff2a8" d="M3-3h2v1H3z M4 2h2v1H4z M-3-5h1v2h-1z M0-1h1v2H0z" />
      </g>
      <path fill="#412834" d="M0 52h320v20H0z" />
      <path fill="#b86040" d="M60 52h176l26 4h39l19 9v7H84z" />
      <path
        fill="#ed994e"
        d="M98 53h131l21 3h-49l-9 3h-83z M193 64h65l13 2h-78z M155 69h29v1h-29z"
      />
      <path
        fill="#75413a"
        d="M179 56h20l-29 16h-32z M208 57h5l24 15h-13z M271 58h14v1h-14z M100 60h58v2h-58z"
      />
      <path
        fill="#322530"
        d="M0 48h40v-3h8v5h30v8h19v14H0z M261 65h12v-5h29v-6h18v18h-59z M97 56h73v3H97z"
      />
      <path
        fill="#965040"
        d="M264 58h8v11h-8z M274 56h9v12h-9z M282 57h12v8h-12z M301 46h12v15h-12z"
      />
      <path
        fill="#f1b562"
        d="M264 59h8v1h-8z M274 57h9v1h-9z M283 58h11v1h-11z M301 48h12v2h-12z"
      />
      <path fill="#222332" d="M264 62h8v2h-8z M274 60h9v2h-9z M288 58h1v8h-1z M301 53h12v2h-12z" />
      <path
        fill="#de8253"
        d="M109 65h12v1h-12z M119 69h20v1h-20z M222 60h7v1h-7z M238 69h18v1h-18z"
      />
      <path fill="#613139" d="M158 64h9v1h-9z M182 60h8v1h-8z M212 69h7v2h-7z M247 59h6v1h-6z" />
    </>
  );
}

export function RustwaterScene(rig: ParkedRigProps) {
  return (
    <svg class="town-panorama" viewBox="0 0 320 72" aria-hidden="true" shape-rendering="crispEdges">
      <DryValley />
      <WindPump />
      <WaterTower />
      <RepairYard />
      <ParkedRig {...rig} panorama />
    </svg>
  );
}
