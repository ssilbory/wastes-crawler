import { ParkedRig, type ParkedRigProps } from './ParkedRig.tsx';
import { CargoTrolley, PumpSign } from './GateTraffic.tsx';

function CityEdge() {
  return (
    <>
      <defs>
        <linearGradient id="nine-sky" x2="0" y2="1">
          <stop stop-color="#2b3459" />
          <stop offset=".29" stop-color="#985879" />
          <stop offset=".56" stop-color="#ff9366" />
          <stop offset="1" stop-color="#fdc180" />
        </linearGradient>
        <pattern id="nine-fence" width="12" height="16" patternUnits="userSpaceOnUse">
          <path fill="#473547" d="M0 0h12v16H0z" />
          <path fill="#764852" d="M2 1h7v15H2z" />
          <path fill="#a76255" d="M2 1h1v12H2z M4 2h4v1H4z" />
          <path fill="#352e41" d="M6 4h1v12H6z M9 0h2v16H9z" />
        </pattern>
      </defs>
      <path fill="url(#nine-sky)" d="M0 0h320v72H0z" />
      <path
        fill="#d47476"
        d="M0 14h49v1H0z M43 19h42v-2h16v2h14v1H43z M133 13h24v1h-24z M237 18h35v-2h25v3h-60z"
      />
      <path
        fill="#ffda8d"
        d="M119 13h10v1h2v2h2v3h1v5h-20v-5h1v-3h2v-2h2z M114 25h20v2h-20z M116 28h16v1h-16z M119 30h10v1h-10z"
      />
      <path
        fill="#fd9970"
        d="M94 23h26v1H94z M130 21h26v1h-26z M75 25h17v1H75z M251 22h39v1h-39z"
      />
      <path
        fill="#a25b6b"
        d="M0 33h19l12-6h13l9 3 20 2 15-5h10l11 6 8 1 24-5 19 2 11-5 21 3 11 9 36-4 23-6 31 4 27-6v29H0z"
      />
      {/* Towers on the city side of the checkpoint. */}
      <path
        fill="#67405e"
        d="M0 40V25h14v8h10V12h3V8h1v4h3v14h7v-5h8v10h8V20h4v-2h5v20h9V26h5v5h5v4h10V23h4v-6h1v6h3v13h7v-4h4v5h16v-2h17V24h3v-4h2v4h3v7h6V16h2V8h1v8h4v16h8v16H0z M240 38V20h6v8h4V17h5v18h14V23h3v-3h8v7h3v-5h8v5h12V8h6v14h11v23h-80z"
      />
      <path
        fill="#ff9967"
        d="M25 15h2v6h-2z M40 24h4v1h-4z M55 22h1v4h-1z M58 22h2v1h-2z M74 27h1v3h-1z M93 25h4v1h-4z M159 19h4v1h-4z M159 21h4v1h-4z M304 10h1v8h-1z"
      />
      <path fill="url(#nine-fence)" d="M0 36h43v-3h44v4h50v-2h50v19H0z M237 36h83v18h-83z" />
      <path
        fill="#252136"
        d="M0 43h188v3H0z M0 50h320v22H0z M0 35h44v1H0z M44 32h43v1H44z M87 36h50v1H87z M137 34h45v1h-45z"
      />
      {/* Power lines, insulators and a low workshop roof. */}
      <path
        fill="none"
        stroke="#211f34"
        d="M-1 6Q26 22 70 7Q113 36 172 13 M-1 10Q29 26 70 11Q107 40 172 15 M238 9Q278 28 321 2"
      />
      <path
        fill="#1b1d2f"
        d="M68 2h3v48h-3z M60 6h20v2H60z M63 4h2v3h-2z M75 4h2v3h-2z M61 10h17v2H61z M0 25h40l20 7v20H0z"
      />
      <path fill="#ce6152" d="M0 25h41l21 7h-6l-16-5H0z" />
      <path fill="#86dfde" d="M6 31h28v1H6z M40 34h8v3h-8z M49 34h4v3h-4z" />
    </>
  );
}

function Checkpoint() {
  return (
    <>
      <defs>
        <pattern id="nine-stripes" width="8" height="8" patternUnits="userSpaceOnUse">
          <path fill="#f49d44" d="M0 0h8v8H0z" />
          <path fill="#292137" d="M0 0h4L0 4z M8 0v4L4 8H0z" />
        </pattern>
        <g id="nine-post">
          <path fill="#191d31" d="M0 54V23l5-10h16v41z" />
          <path fill="#494156" d="M2 52V25l5-10h9v37z" />
          <path fill="#a95c55" d="M2 47V25l5-10h2L5 26v21z M8 30h6v11H8z" />
          <path fill="url(#nine-stripes)" d="M2 46h14v6H2z" />
          <path fill="#ff5a42" d="M8 32h6v1H8z M8 35h6v1H8z M8 38h6v1H8z" />
          <path fill="#9de7ee" d="M18 30h1v15h-1z" />
        </g>
      </defs>
      <path
        fill="#191c30"
        d="M173 13h69v15h-69z M172 4h2v30h-2z M241 4h2v30h-2z M183 3h1v11h-1z M230 0h1v15h-1z"
      />
      <path fill="#4a495c" d="M183 24h49v27h-49z" />
      <path
        fill="#2d293e"
        d="M188 28h40v3h-40z M188 33h40v3h-40z M188 38h40v3h-40z M188 43h40v3h-40z M206 28h3v23h-3z"
      />
      <path fill="#986059" d="M188 31h38v1h-38z M188 41h38v1h-38z" />
      <use href="#nine-post" x="165" />
      <use href="#nine-post" transform="translate(250 0) scale(-1 1)" />
      <path fill="#34273b" d="M177 11h61v14h-61z M193 7h29v19h-29z" />
      <path
        fill="#da654e"
        d="M177 11h18v2h-18z M221 11h17v2h-17z M193 7h29v2h-29z M176 24h63v2h-63z"
      />
      <path fill="#171e2f" d="M179 15h14v7h-14z M222 15h14v7h-14z M195 9h25v17h-25z" />
      <path
        fill="#84ccdc"
        d="M180 16h3v4h-3z M184 16h4v4h-4z M189 16h3v4h-3z M223 16h4v4h-4z M228 16h3v4h-3z M232 16h3v4h-3z"
      />
      {/* Backlit station number. */}
      <path
        fill="#ffcb68"
        fill-rule="evenodd"
        d="M198 11h8v12h-8z M200 13v8h4v-8z M209 11h8v12h-7v-2h5v-3h-6z M211 13v3h4v-3z"
      />
      <path class="gate-beacon" fill="#ff6458" d="M182 2h3v2h-3z M229 0h3v2h-3z" />
      <path fill="#201f33" d="M166 3h14v6h-14z M235 3h14v6h-14z" />
      <path fill="#e4ffff" d="M167 4h5v3h-5z M173 4h6v3h-6z M236 4h5v3h-5z M242 4h6v3h-6z" />
      <path fill="#a3feff" opacity=".19" d="M167 7h12l-22 47h-35z M236 7h12l40 47h-35z" />
    </>
  );
}

function Forecourt() {
  return (
    <>
      <defs>
        <g id="nine-pump">
          <path fill="#171d30" d="M0 0h11v15H0z M11 3h3v9h-3v-1h2V5h-2z" />
          <path fill="#cd5949" d="M1 1h9v12H1z" />
          <path fill="#9af4e0" d="M2 2h7v4H2z" />
          <path fill="#622f47" d="M2 7h7v2H2z M5 10h2v2H5z" />
        </g>
      </defs>
      <path fill="#393045" d="M0 54h320v10H0z" />
      <path fill="#714556" d="M192 51h30l26 21H163z" />
      <path
        fill="#d3855f"
        d="M193 52h2l-5 5h-3z M182 61h4l-11 10h-7z M218 52h2l6 5h-4z M226 61h4l13 10h-7z"
      />
      <path
        fill="#ab5e58"
        d="M131 55h38v1h-38z M135 58h14v1h-14z M156 62h20v1h-20z M244 58h36v1h-36z M255 60h46v1h-46z M208 54h9v1h-9z M191 60h27v1h-27z M210 68h13v1h-13z"
      />
      <path fill="#12182c" d="M251 22h66v8h-6v24h-4V30h-46v24h-4V30h-6z M254 52h60v4h-60z" />
      <path fill="#e66047" d="M250 21h68v5h-68z" />
      <path fill="#ffb458" d="M251 22h66v1h-66z M258 31h1v19h-1z M308 31h1v19h-1z" />
      <path fill="#baffed" d="M263 28h17v2h-17z M288 28h17v2h-17z" />
      <path fill="#6ee5df" opacity=".17" d="M263 30h42l9 22h-59z" />
      <use href="#nine-pump" x="265" y="38" />
      <use href="#nine-pump" x="288" y="38" />
      <PumpSign />
      <path fill="#131829" d="M264 64h56v8h-56z M260 60h53v5h-53z M0 62h103v10H0z" />
      <path fill="url(#nine-stripes)" d="M261 59h52v5h-52z" />
    </>
  );
}

export function GateNineScene(props: ParkedRigProps) {
  return (
    <svg class="town-panorama" viewBox="0 0 320 72" aria-hidden="true" shape-rendering="crispEdges">
      <CityEdge />
      <Checkpoint />
      <Forecourt />
      <CargoTrolley />
      <path fill="#151528" d="M100 56h67v3h-67z" />
      <ParkedRig {...props} panorama />
    </svg>
  );
}
