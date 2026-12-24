import { Cart, Post } from './StreetPieces.tsx';
import { Desert, Well, Palm, Pool } from './Desert.tsx';
import { SaltHeaps } from './TradeStreets.tsx';

export function WellHouse() {
  return (
    <>
      <Desert land="fringe" />
      <path fill="#472737" d="M164 54V26h12V13h22v8h34v-8h22v14h9v27z" />
      <path fill="#b75434" d="M166 52V27h12V15h15v37z M236 52V15h14v14h9v23z M193 22h43v6h-43z" />
      <path
        fill="#f39a53"
        d="M175 12h24v3h-24z M230 12h25v3h-25z M191 21h45v2h-45z M177 17h3v10h-3z M240 17h2v11h-2z M181 33h9v1h-9z M244 35h6v1h-6z"
      />
      <path fill="#2f2030" d="M184 19h4v8h-4z M244 19h4v8h-4z M194 54V31h41v23z" />
      <path fill="#d99350" d="M201 48V36l7-7h11l8 7v12z" />
      <path fill="#31797c" d="M200 45h29v3h-29z" />
      <path fill="#352333" d="M189 55V34l12 3v17z M229 54V37l10-3v21z" />
      <path fill="#97623c" d="M191 36h8v2h-8z M231 36h6v2h-6z" />
      <g transform="translate(214 57) scale(.75)">
        <Well x={0} y={0} />
      </g>
      <Palm x={124} y={53} />
      <Post x={259} y={33} />
    </>
  );
}

export function Cistern() {
  return (
    <>
      <Desert land="fringe" />
      <path fill="#583036" d="M149 55l29-22h72l25 22v5H149z" />
      <path fill="#e69557" d="M145 54h132v3H145z M162 45h97v2h-97z M173 39h83v1h-83z" />
      <path
        fill="#231b29"
        d="M163 50h91v4h-91z M166 42h8V14h4v28h3v10h-15z M244 48V14h5v34z M171 12h81v5h-81z"
      />
      <path fill="#814731" d="M170 13h82v2h-82z M205 19h2v31h-2z M198 44h17v8h-17z" />
      <circle fill="#331d2e" cx="206" cy="16" r="9" />
      <circle fill="#b9653d" cx="206" cy="16" r="6" />
      <circle fill="#281526" cx="206" cy="16" r="3" />
      <path fill="#fac674" d="M161 53h88v1h-88z M199 45h16v1h-16z M175 18h1v22h-1z" />
    </>
  );
}

export function Carts() {
  return (
    <>
      <Desert land="fringe" sunX={129} />
      <Pool />
      <Palm x={170} y={51} />
      <Palm x={211} y={59} />
      <Palm x={244} y={52} />
      <Cart x={131} y={52} />
      <Cart x={265} y={55} />
      <Cart x={306} y={59} />
    </>
  );
}

export function SaltRoad() {
  return (
    <>
      <Desert land="flats" sunX={132} />
      <path fill="#ffe1a7" d="M111 44h8l172 28h-44z M252 44h8l-99 28h-41z" />
      <SaltHeaps x={202} y={45} />
      <Cart x={267} y={55} />
      <Post x={164} y={31} />
    </>
  );
}

export function GlassPool() {
  return (
    <>
      <Desert land="flats" />
      <Pool />
      <path fill="#1c4758" d="M104 49l29-17 25 13 33-25 20 13 8-21 17 18 17-8 18 31-41-10h-61z" />
      <path
        fill="#399497"
        d="M107 48l27-14 11 9z M163 43l28-22 3 19z M203 42l16-29 4 29z M236 32l17-9 2 22z"
      />
      <path
        fill="#a7f4d2"
        d="M178 37l13-16-3 9z M211 31l8-18-2 14z M238 32l15-9-7 9z M209 54h13v1h-13z"
      />
    </>
  );
}

export function Grove() {
  return (
    <>
      <Desert land="dunes" sunX={136} />
      <Pool />
      <Palm x={118} y={58} />
      <Palm x={168} y={51} />
      <Palm x={194} y={49} />
      <Palm x={257} y={55} />
      <Palm x={278} y={59} />
    </>
  );
}

export function SandShip() {
  return (
    <>
      <Desert land="dunes" />
      <path
        fill="#371e2c"
        d="M120 31l32 13 102-3 28-17-15 24-22 9h-83l-23-9z M205 6h4v40h-4z M164 20h89v3h-89z"
      />
      <path fill="#e9a167" d="M205 12l-36 27h34z M211 11l24 11-6 12-17-6z" />
      <path
        fill="#6e3430"
        d="M153 44l-10-17 6 1 12 17z M176 47l-9-18 5 1 11 16z M225 44l8-15 5-2-7 17z M249 46l10-21h5l-9 22z"
      />
      <path fill="#b75937" d="M147 43l101 1 15-5-4 6-18 7h-73z" />
      <path fill="#ffb467" d="M149 43h105v2H149z M211 48h29v1h-29z M206 7h2v36h-2z" />
      <path fill="#fa873f" d="M133 62l47-10 35 5 43-6 40 12-53-7-33 5z" />
    </>
  );
}

export function RuinedGate() {
  return (
    <>
      <Desert land="bones" />
      <path
        fill="#332937"
        d="M135 53V37h11v-4h18V18h13v-8h12v4h51V9h12v8h9v28h16v11h-44V31l-10-8h-20l-11 8v24z"
      />
      <path fill="#867268" d="M166 46V20h14v-8h6v36h-9v-5z M189 16h53v5h-53z M238 23h18v26h-17z" />
      <path
        fill="#d9c096"
        d="M167 20h11v2h-11z M206 14h12v10h-12z M239 23h12v2h-12z M173 38h7v2h-7z M239 41h9v1h-9z"
      />
      <path
        fill="#524354"
        d="M167 28h18v2h-18z M238 32h18v2h-18z M174 30h2v7h-2z M246 24h2v9h-2z M155 48h22v8h-22z M249 48h28v8h-28z"
      />
      <path
        fill="#b99e89"
        d="M151 47h25v2h-25z M253 48h24v1h-24z M228 20l13 9-1 4-15-11z M202 21l-12 11v-4l9-8z"
      />
      <Post x={202} y={32} />
    </>
  );
}

export function AshWell() {
  return (
    <>
      <Desert land="bones" />
      <path fill="#564857" d="M0 43l119-19 61 23 70-13 70 15v23H0z" />
      <path fill="#96848a" d="M0 43l119-19-19 8 67 15 83-13-52 15 122 15v8H0z" />
      <path
        fill="#cebab2"
        d="M55 44h93v1H55z M94 34h21v1H94z M188 58h69v2h-69z M169 63h41v1h-41z"
      />
      <Well x={209} y={56} />
      <Post x={261} y={35} />
    </>
  );
}

export function SignalTower() {
  return (
    <>
      <Desert land="scar" sunX={135} />
      <path
        fill="#201927"
        d="M173 55l8-29-6-3V12h9v5h8v-5h8v5h8v-5h9v11l-6 3 9 29z M198 55V38h50v-8h13v25z"
      />
      <path
        fill="#984032"
        d="M183 26h12v26h-20z M176 19h39v3h-39z M222 40h28v12h-25z M251 32h6v6h-6z"
      />
      <path
        fill="#ff9839"
        d="M183 24h25v1h-25z M201 32h3v7h-3z M192 4h2v11h-2z M194 5h21l-6 4h-15z"
      />
      <path fill="#3a2131" d="M186 31h4v9h-4z M226 42h4v6h-4z M181 45h13v1h-13z M188 47h2v5h-2z" />
      <path fill="#e46b35" d="M183 27h2l-7 23h-2z M224 40h15v1h-15z" />
      <Post x={236} y={36} />
    </>
  );
}

export function Sunscar() {
  return (
    <>
      <Desert land="scar" />
      <path
        fill="#321929"
        d="M98 42h24V31h4v9h30v-5h13V24h6v10h15v-5h13v-8h23V11h7v8h5V7h4v14h8v10h10v13H98z"
      />
      <path fill="#e0592e" d="M227 14h2v4h-2z M239 11h2v7h-2z M217 25h5v2h-5z M231 27h10v2h-10z" />
      <Well x={194} y={60} />
      <Post x={258} y={35} />
    </>
  );
}
