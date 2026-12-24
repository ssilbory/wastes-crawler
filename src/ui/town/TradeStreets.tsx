import { Cart, Cottage, Hills, Post, Road, Sky } from './StreetPieces.tsx';
import { Chimney } from './StreetLife.tsx';

export function Forge() {
  return (
    <>
      <Sky x={128} y={23} colors={['#452b50', '#ff854a', '#ffe89a']} />
      <Hills far="#ad5058" near="#71394a" />
      <path
        fill="#492639"
        d="M0 38h70V23h8v7h7V15h5v22h11V26h6v10h12v-4h8v5h21V18h7v11h10V14h8v29h105V22h13V10h5v20h24v27H0z"
      />
      <path
        fill="#ff9942"
        d="M86 14h5v2h-5z M149 19h3v4h-3z M165 14h8v1h-8z M98 39h14v2H98z M123 34h2v2h-2z"
      />
      <Chimney x={88} y={14} />
      <Chimney x={169} y={13} />
      <Road />
      <Cottage x={151} y={40} scale={0.72} flip />
      <Cottage x={90} y={38} flip scale={1.52} smoke />
      <Cottage x={288} y={36} scale={1.3} />
      <defs>
        <pattern id="kiln-bricks" width="20" height="10" patternUnits="userSpaceOnUse">
          <path fill="#321f2a" d="M0 0h20v10H0z" />
          <path
            fill="#743d39"
            d="M0 0h9v4H0z M10 0h9v4h-9z M0 5h4v4H0z M5 5h9v4H5z M15 5h5v4h-5z"
          />
          <path fill="#a4553b" d="M0 0h7v1H0z M6 5h6v1H6z" />
        </pattern>
        <radialGradient id="forge-glow">
          <stop stop-color="#ffd04f" />
          <stop offset="1" stop-color="#ff3d08" stop-opacity="0" />
        </radialGradient>
      </defs>
      <path fill="#281d2b" d="M155 55V22h29l13-9h53l14 9h37v33z M205 17V2h36v15z" />
      <path fill="url(#kiln-bricks)" d="M209 4h26v10l25 15v22h-75V29l24-15z" />
      <path fill="#210f21" d="M197 47V33l12-10h26l11 10v14z M203 4h38v4h-38z" />
      <path
        fill="#c8663c"
        d="M190 44V32l16-13 4 4-15 12v9z M212 18h19v4h-19z M234 22l4-3 14 12v13h-4V33z M205 4h35v1h-35z"
      />
      <path fill="#ef4d18" d="M201 46v-8l5 4 2-12 7 9 7-15 3 11 7-6-1 11 9-5 3 11z" />
      <path fill="#ffad24" d="M204 46l6-9 4 5 5-12 4 9 4-5 3 9 6-6 4 9z" />
      <path fill="#fff4a0" d="M209 46l7-4 3-6 3 7 6-4 5 7z M206 28h1v2h-1z M231 24h1v2h-1z" />
      <ellipse
        class="street-light"
        cx="221"
        cy="42"
        rx="47"
        ry="29"
        fill="url(#forge-glow)"
        opacity=".68"
      />
      <path
        fill="#3b2030"
        d="M177 46h91v9h-91z M162 25h6v34h-6z M281 22h7v37h-7z M143 22h48v5h-48z M256 21h50v6h-50z M168 36v-5l9-8h5z"
      />
      <path
        fill="#f58336"
        d="M181 46h81v2h-81z M167 32h1v24h-1z M281 25h2v30h-2z M258 23h31v1h-31z"
      />
      <path fill="#281827" d="M144 72V60h33v-5h86v4h57v13z" />
      <path fill="#904438" d="M173 60h85v2h-85z M191 65h52v2h-52z M252 63h21v2h-21z" />
      <path fill="#a85d42" d="M180 54h75v7h-75z M204 60h20v4h-20z" />
      <path fill="#161522" d="M194 47h39v8h-7l-3 3v3l7 4h-32l7-5v-5h-5l-7-3-6-5z" />
      <path fill="#c58771" d="M187 46h46v2h-44z M207 56h2v4h-2z M220 62h4l4 2h-6z" />
      <path fill="#ffda82" d="M206 45h23v2h-23z" />
      <g transform="translate(249 48) rotate(32)">
        <path fill="#1c1420" d="M-2-3h5v22h-5z M-10-9H9v10h-19z" />
        <path fill="#ad5434" d="M-1 1h2v17h-2z" />
        <path fill="#ad8591" d="M-10-9H9v2h-19z M-10-8h3v8h-3z" />
      </g>
      <path fill="#eeae6e" d="M219 43h2v2h-2z M214 40h1v2h-1z M270 29h1v9h-1z M273 29h1v8h-1z" />
      <path fill="#1b1724" d="M269 38h6v3h-6z M158 52h15v2h-15z M153 55h19v3h-19z" />
      <Post x={147} y={35} />
    </>
  );
}

export function SaltHeaps({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path fill="#768ea9" d="M-50 0l20-14 6 2 15-15h7l19 15 8-4L49 0z" />
      <path fill="#d5e6ef" d="M-48-1l18-13 6 2 15-15h7l8 9-4 1 11 13 12-12L44-2z" />
      <path
        fill="#fff9dc"
        d="M-36-2l27-25h6l-12 16 5-1-7 7z M-48-2l18-12-4 8z M12-3l13-13-4 8 9 4z"
      />
      <path fill="#a2c7d6" d="M-24-2h12v1h-12z M-8-8h4v1h-4z M2-4h5v1H2z M27-5h6v1h-6z" />
    </g>
  );
}

export function SaltPans() {
  return (
    <>
      <Sky colors={['#458eb4', '#f9dfab', '#fffbdd']} x={166} y={19} />
      <Hills far="#97b9bc" near="#587887" />
      <path
        fill="#385267"
        d="M0 32h41l11-12 16 12h30l8-6 9 6h10l9-4 7 4h15l10-5 8 5h65l12-10 8 9h61v17H0z"
      />
      <Cottage x={36} y={28} scale={0.86} roof="#4c7485" />
      <Cottage x={94} y={32} scale={0.58} roof="#507886" />
      <Cottage x={315} y={28} scale={0.95} flip roof="#48687e" />
      <path fill="#43889b" d="M0 37h320v35H0z" />
      <path fill="#8fdbe1" d="M0 38h320v4H0z M0 45h320v7H0z M0 56h320v14H0z" />
      <path
        fill="#ffefbf"
        d="M151 38h30v1h-30z M143 41h43v1h-43z M145 46h30v2h-30z M163 49h31v2h-31z M146 57h39v2h-39z"
      />
      <path
        fill="#5d545c"
        d="M0 42h320v2H0z M0 52h320v4H0z M144 37h3l-41 35H90z M190 37h2l23 35h-15z M22 37h3l50 35H59z"
      />
      <path
        fill="#f8efcd"
        d="M0 42h320v1H0z M0 52h320v1H0z M143 37h2l-48 35H86z M188 37h2l14 35h-6z"
      />
      <g transform="translate(102 20)">
        <path fill="#303649" d="M-2 0H2l5 20H-7z" />
        <g transform="rotate(32)">
          <path fill="#3a4050" d="M-2-20h4v40h-4z M-20-2h40v4h-40z" />
          <path
            fill="#fff0cb"
            d="M-1-20h5L1-4h-2z M20-1v5L4 1v-2z M1 20h-5L-1 4h2z M-20 1v-5l16 3v2z"
          />
        </g>
        <path fill="#ef9b64" d="M-2-2h4v4h-4z" />
      </g>
      <path fill="#3f4656" d="M0 54h72l73 18H0z M172 72l40-18h108v18z" />
      <path fill="#896f63" d="M181 71l35-17h104v7l-99 2z" />
      <SaltHeaps x={236} y={51} />
      <SaltHeaps x={38} y={56} />
      <path
        fill="#fdf4d3"
        d="M193 51h57v2h-57z M240 56h10v1h-10z M203 61h13v1h-13z M221 57h8v1h-8z"
      />
      <Cart x={288} y={57} />
    </>
  );
}
