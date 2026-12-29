import { Chimney, Lamplight } from './StreetLife.tsx';

type Point = { x: number; y: number };

export function Sky({
  colors,
  x,
  y = 21,
  eclipse = false,
}: {
  x: number;
  y?: number;
  colors: [string, string, string];
  eclipse?: boolean;
}) {
  const [top, horizon, sun] = colors;
  return (
    <>
      <defs>
        <linearGradient id="street-sky" x2="0" y2="1">
          <stop stop-color={top} />
          <stop offset=".64" stop-color={horizon} />
        </linearGradient>
        <radialGradient id="street-halo">
          <stop stop-color={sun} />
          <stop offset="1" stop-color={sun} stop-opacity="0" />
        </radialGradient>
      </defs>
      <path fill="url(#street-sky)" d="M0 0h320v72H0z" />
      <circle cx={x} cy={y} r="34" fill="url(#street-halo)" opacity=".65" />
      <circle cx={x} cy={y} r="10" fill={sun} />
      {eclipse && <circle cx={x} cy={y} r="8" fill={top} />}
      <path
        fill={horizon}
        opacity=".65"
        d="M0 11h28V9h22V7h20v3h16v3H0z M87 20h12v-2h9v2h12v1H87z M224 14h32v-3h14V9h50v5z M168 6h18v1h-18z"
      />
      <path
        fill={sun}
        opacity=".54"
        d="M29 13h66v1H29z M74 16h30v1H74z M108 21h12v1h-12z M203 17h28v1h-28z M245 14h50v1h-50z"
      />
    </>
  );
}

export function Hills({ far, near }: { far: string; near: string }) {
  return (
    <>
      <path
        fill={far}
        d="M0 31 19 18 28 23 54 12 79 26 96 22 115 32 139 27 155 34 179 25 191 28 211 15 235 26 243 23 265 28 294 15 320 28V72H0z"
      />
      <path
        fill={near}
        d="M0 31 40 24 72 33 98 29 122 36 159 38 174 32 218 38 250 31 271 33 306 25 320 27V72H0z"
      />
    </>
  );
}

export function Cottage({
  x,
  y,
  scale = 1,
  flip = false,
  roof = '#994d45',
  smoke = false,
}: Point & { scale?: number; flip?: boolean; roof?: string; smoke?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${flip ? -scale : scale} ${scale})`}>
      <path fill="#241f30" d="M-2 0 13-17h15v-5h6v5h5L53 0v2h-3v15H1V2h-3z" />
      <path fill={roof} d="M15-15h23L49-1H26z" />
      <path fill="#c58d67" d="M4-1l9-12 10 12v15H4z M29-20h3v8h-3z" />
      <path fill="#745155" d="M27 3h21v11H27z M4 4h18v10H4z" />
      <path
        fill="#392739"
        d="M12-12h2V0h-2z M3 0h21v3H3z M10 5h6v11h-6z M28 4h7v8h-7z M40 4h6v8h-6z M37 3h2v12h-2z"
      />
      <path
        fill="#ffe19b"
        d="M5 6h3v4H5z M18 6h3v4h-3z M29 5h2v5h-2z M32 5h2v5h-2z M41 5h3v5h-3z"
      />
      <path
        fill="#ffcb88"
        opacity=".62"
        d="M13-17h26v1H13z M19-13h6v1h-6z M33-9h6v1h-6z M23-6h7v1h-7z M35-3h9v1h-9z M28-22h6v1h-6z"
      />
      {smoke && <Chimney x={31} y={-22} />}
    </g>
  );
}

export function Road() {
  return (
    <>
      <path fill="#372838" d="M0 49h320v23H0z" />
      <path fill="#966457" d="M190 49h13l49 23H122z" />
      <path fill="#d09365" d="M193 49h7l23 14h-28l-15 6h-34z" />
      <path
        fill="#613f45"
        d="M182 55h16v1h-16z M196 60h13v1h-13z M167 63h12v2h-12z M187 66h21v2h-21z M211 69h13v1h-13z"
      />
      <path
        fill="#edb77b"
        d="M180 59h11v1h-11z M202 57h7v1h-7z M163 66h14v1h-14z M212 64h12v1h-12z"
      />
    </>
  );
}

export function Cart({ x, y }: Point) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path fill="#281d2a" d="M-36-4h50v3h-50z M-18-14h33v10h-33z" />
      <path fill="#a35339" d="M-17-13h31v8h-31z" />
      <path fill="#e69c5d" d="M-17-13h31v2h-31z M-17-9h31v1h-31z" />
      <path fill="#4c2d30" d="M-14-14h3v10h-3z M9-14h3v10H9z" />
      <circle r="8" fill="#271c29" />
      <circle r="6" fill="#b87146" />
      <circle r="5" fill="#382531" />
      <path fill="#b87146" d="M-1-6h2V6h-2z M-6-1H6v2H-6z" />
      <path fill="#f8c27a" d="M-1-1h2v2h-2z" />
    </g>
  );
}

export function Post({ x, y }: Point) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        fill="#221d2a"
        d="M-11 25V-9h3v34z M-12-7H4v2h-16z M-9 0v-2l6-5h3z M-1-6h2v4h-2z M-4-3h8v7h-8z"
      />
      <path fill="#ff943c" d="M-2-2h4v5h-4z" />
      <Lamplight x={0} y={0} />
    </g>
  );
}
