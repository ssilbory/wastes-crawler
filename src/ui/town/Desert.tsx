import { Sky } from './StreetPieces.tsx';

// Sky, horizon, sun, far ridge, near ridge, sand, sunlit sand.
const deserts = {
  fringe: ['#853f43', '#ffb464', '#ffed9b', '#c26b43', '#87433a', '#b26843', '#edaa58'],
  flats: ['#34677a', '#f3e5a6', '#fff4b5', '#72a294', '#36575b', '#62978c', '#a9c5a2'],
  dunes: ['#76314a', '#ff9960', '#ffdf84', '#d05037', '#963437', '#bd4d33', '#fc8846'],
  bones: ['#51455b', '#c6ae87', '#ffe399', '#827475', '#564854', '#736065', '#ada092'],
  scar: ['#281a33', '#e5492b', '#ffc347', '#912e31', '#481e2a', '#642634', '#bc3b29'],
} as const;

function Huts({ flip = false, brick, light }: { flip?: boolean; brick: string; light: string }) {
  return (
    <g transform={`scale(${flip ? -1 : 1} 1)`}>
      <path fill="#3c2730" d="M0 0v-31h28v7h16v-13h24v18h30v-6h17v25z" />
      <path
        fill={brick}
        d="M0-29h19v26H0z M24-22h16v20H24z M47-35h15v16H47z M44-17h39v15H44z M96-23h11v21H96z"
      />
      <path fill="#6b3830" d="M0-18h34v14H0z M49-22h5v7h-5z M63-33h4v14h-4z M84-16h8v13h-8z" />
      <path
        fill={light}
        d="M0-31h24v2H0z M41-37h25v2H41z M23-24h18v2H23z M39-19h51v2H39z M54-12h5v1h-5z M75-15h5v1h-5z M95-25h16v2H95z"
      />
      <path
        fill="#392332"
        d="M6-28h5v5H6z M51-31h4v5h-4z M59-15h9v13h-9z M72-12h5v6h-5z M30-33h2v18h-2z M27-14h4v13h-4z M98-18h5v7h-5z"
      />
      <path fill="#ffcc76" d="M52-30h1v3h-1z M73-11h2v3h-2z M99-17h2v4h-2z" />
      <path fill="#2d1b29" d="M0-5h42v-5h9v4h32v-3h6v4h18v-2h10v7H0z" />
    </g>
  );
}

export function Desert({ land, sunX = 148 }: { land: keyof typeof deserts; sunX?: number }) {
  const [top, sky, sun, far, near, sand, light] = deserts[land];
  return (
    <>
      <Sky colors={[top, sky, sun]} x={sunX} y={20} eclipse />
      <path fill={far} d="M0 21l36-6 43 10 24-4 44 15 32-5 21-10 45 10 44-15 31 3v42H0z" />
      {land === 'fringe' && (
        <path fill={near} d="M95 35V17h5v8h12v14h-4V28h-9v7z M83 13h22v3H83z M96 13h2v5h-2z" />
      )}
      {land === 'bones' && (
        <path
          fill={light}
          d="M85 40l-1-9 7-12 5-2-6 13 1 10z M97 37l2-14 8-6-4 10-1 10z M109 39l2-12 7-7-4 11v8z M119 40l3-9 5-4-4 13z"
        />
      )}
      {land === 'flats' && (
        <path
          fill="#99dcc7"
          d="M68 37l19-18-2 10 10-7 6 7 12-13 9 15 17 5z M239 33l20-15 6 7 7-13 11 16z"
        />
      )}
      {land === 'scar' && (
        <path fill={near} d="M45 30h27V13h3v13h11V15h7v10h5v-6h6v11h15v-9h4v20H45z" />
      )}
      {land === 'dunes' && (
        <path fill={light} d="M0 27l91-13 38 16-38-10-54 15z M207 24l98-9 15 6-14-2-62 11z" />
      )}
      <path fill={near} d="M0 32l35-6 41 7 26-3 44 10 23-1 29-6 27 5 56-16 39 6v32H0z" />
      <path fill={sand} d="M0 45l63 2 40-5 47 6 42-5 69 4 59-6v31H0z" />
      <path
        fill={light}
        d="M91 45l12-3 43 6 39-4-28 6z M127 72l59-15h62l-60 8-13 7z M258 55l62-12v6z"
      />
      <path
        fill={near}
        d="M104 56h41v1h-41z M136 62h19v1h-19z M185 63h16v1h-16z M203 60h26v1h-26z M218 67h7v1h-7z M231 63h32v2h-32z M271 69h38v1h-38z"
      />
      <g
        transform={
          land === 'fringe'
            ? 'translate(0 54)'
            : land === 'dunes'
              ? 'translate(76 50) scale(.8)'
              : 'translate(-24 51)'
        }
      >
        <Huts flip={land === 'dunes'} brick={sand} light={light} />
      </g>
      <g
        transform={
          land === 'bones' ? 'translate(345 56) scale(.95)' : 'translate(344 50) scale(.73)'
        }
      >
        <Huts brick={sand} light={light} flip />
      </g>
      <path fill="#402433" d="M0 46h64l86 26H0z M260 72l31-11h29v11z" />
      <path fill={near} d="M0 40h88l14 12H0z M265 39h55v5h-58z" />
      <path fill={light} d="M0 40h88v2H0z M265 39h55v1h-55z" />
    </>
  );
}

export function Well({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        fill="#321f2d"
        d="M-19-33h4V-9h-4z M15-33h4V-9h-4z M-23-32h46v4h-46z M-24-12h48v12h-48z"
      />
      <path fill="#995339" d="M-22-9h44v7h-44z M-18-27h1v15h-1z M16-27h1v15h-1z" />
      <path
        fill="#ffbf6c"
        d="M-23-32h43v1h-43z M-22-12h44v2h-44z M-20-8h9v1h-9z M1-5h12v1H1z M19-27h1v14h-1z"
      />
      <path fill="#3a2330" d="M-1-31h2v9h-2z M-6-22H6v9H-6z M-10-9h1v4h-1z M9-9h1v4H9z" />
      <path fill="#50999a" d="M-12-13h25v1h-25z M-4-21h8v2h-8z" />
      <path fill="#d8884e" d="M-4-19h8v4h-8z M-5-33H5v6H-5z" />
    </g>
  );
}

export function Palm({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path fill="#38282a" d="M-3 0h7l-6-19v-15h-4v15z" />
      <path fill="#a95731" d="M-3-29h1v9l5 18H1l-4-17z" />
      <path
        fill="#253233"
        d="M-4-31l-19 7 6-8 11-2-16-5 9-2 8 4-6-12 8 5 2 8 14-8 6 3-18 8 17 1 4 6-10-3-10-1 8 9-1 5-11-12-8 10-2-5z"
      />
      <path
        fill="#6a7540"
        d="M-4-33l-17 8 6-6z M-4-35l-10-5 7 1z M0-34l12-9 5 2z M1-32l15 1 2 3z M-2-36l-6-10 5 4z"
      />
    </g>
  );
}

export function Pool() {
  return (
    <>
      <path fill="#263040" d="M98 52l43-7h100l46 12-63 10h-78z" />
      <path fill="#33868b" d="M113 52l40-5h84l39 10-62 8h-61z" />
      <path
        fill="#74d2b7"
        d="M126 52h57v2h-57z M174 58h35v2h-35z M208 49h32v1h-32z M224 57h33v1h-33z M200 62h28v1h-28z"
      />
      <path fill="#ffda88" d="M136 50h25v1h-25z M143 54h35v1h-35z M157 58h10v1h-10z" />
    </>
  );
}
