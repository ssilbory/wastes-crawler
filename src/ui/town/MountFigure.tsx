import type { MountType } from '../../data/schemas/index.ts';

type Kind = MountType['figure'];

function Tack() {
  return (
    <>
      <path fill="#442635" d="M20 16h16v10H20z" />
      <path fill="#ae3c32" d="M21 17h13v8H21z" />
      <path fill="#f6b849" d="M21 23h13v1H21z M26 17h2v8h-2z" />
      <path fill="#553023" d="M20 13h3v2h8v-2h4v5H20z" />
    </>
  );
}

function Elk() {
  return (
    <>
      <path fill="#623c31" d="M12 22h4v14h-6v-2h3z M32 22h3l4 14h-5v-2h2z" />
      <path
        fill="#a96639"
        d="M6 13l7 4 4-2h17l5-7h8l5 5-1 2h-7l-4 9-4 2h-6v10h-5v-2h2l1-8H18l-5 5-5 5H4l7-8v-8z"
      />
      <path fill="#d9934a" d="M13 18h21l5-9h7l2 3h-6l-3 9H14z" />
      <path
        fill="#f8d090"
        d="M9 16h5l2 5h-4z M44 14h6v1h-6z M39 8l-7-5V1h2v2l3 1V1h2v4l3 2 3-3V1h2v4l-3 4h-4z M47 4h4V2h2v3h-6z"
      />
      <path fill="#291d2c" d="M45 10h2v2h-2z M50 13h3v2h-3z" />
      <Tack />
    </>
  );
}

function Goat() {
  return (
    <>
      <path fill="#806159" d="M18 23h3v13h-5v-2h2z M31 24h3l3 12h-5v-2h2z" />
      <path
        fill="#cbb494"
        d="M9 16l5 3 3-1h16l4-6h6l5 6-2 2h-3l-2 6-2-6-2 6-6 2-2 8h-4v-2h2l-1-6h-5l-1-2-7 10H8l6-9-1-7z"
      />
      <path
        fill="#f4dfb9"
        d="M13 20h6l-4 9-2-4z M34 19l4-5h5l3 4h-6l-2 6-2-2-2 5z M41 21l2-2-1 5z"
      />
      <path fill="#b97f4d" d="M37 14l-7-5h-5V7h7l7 4z M40 13l-3-6-6-2h6l5 5z" />
      <path fill="#342333" d="M41 15h2v2h-2z M46 17h2v2h-2z" />
      <g transform="translate(4 5) scale(.82)">
        <Tack />
      </g>
    </>
  );
}

function Boar() {
  return (
    <>
      <path fill="#533337" d="M14 22h4v14h-6l2-4z M32 25h4l4 11h-5z" />
      <path
        fill="#985a45"
        d="M6 24l-3-4 3-4h7l8-4 9 1 5-4v3l5-3 2 6 6 6 5 1v5l-6 2h-9l-4 7h-5l2-7H16l-5 7H6l3-9v-9H6z"
      />
      <path fill="#c77c4b" d="M11 20l7-5h13l8-3-4 8z M42 20l6 3v3h-8z" />
      <path fill="#332536" d="M41 19h3v2h-3z M50 23h3v3h-3z" />
      <path fill="#ffe5aa" d="M44 25h5l4-6v6l-5 3h-5z" />
      <Tack />
      <path fill="#495064" d="M34 14l5-2 6 6-7 1-2 7-4-1z" />
      <path fill="#abc1bf" d="M35 14l4-2 6 6-6-3z M36 19h2v3h-2z" />
    </>
  );
}

function Ox({ pack }: { pack: boolean }) {
  return (
    <>
      <path fill="#543238" d="M15 22h5v14h-6z M34 24h4l4 12h-6z" />
      <path
        fill="#985b37"
        d="M5 16l6-4h18l5-4h6l5 5 2 6 5 6-2 3h-9l-2-3-5 4-1 7h-6v-2h2l-1-6H16l-6 8H4l6-10V15H7v12H4z"
      />
      <path fill="#c98248" d="M10 15l7-3h12l5-4h6l4 5-9 5-19-1-5 6z" />
      {pack && <path fill="#714033" d="M29 10l7-5h6l6 8v7l-7 5-3 6-2-5-3 2-4-6z" />}
      <path fill="#3c2831" d="M40 16h7l3 8-8 1-3-3z M48 25h5v3h-5z" />
      <path
        fill="#fce0a9"
        d={
          pack
            ? 'M41 17l-4-5h2l6 3z M45 18h2v2h-2z'
            : 'M41 17l-7-4-2-6 5 5 7 2z M47 14l6-7-1 7-5 3z M45 18h2v2h-2z'
        }
      />
      {pack ? (
        <>
          <path fill="#42565a" d="M11 12h18v11H11z M16 5h11v8H16z" />
          <path fill="#d8a86b" d="M12 14h15v6H12z M17 6h9v4h-9z" />
          <path fill="#734230" d="M16 12h2v10h-2z M23 11h2v11h-2z M21 5h2v6h-2z" />
        </>
      ) : (
        <g transform="translate(-3 -2)">
          <Tack />
        </g>
      )}
    </>
  );
}

export function MountFigure({ kind }: { kind: Kind }) {
  return (
    <svg
      class="mount-figure"
      width="70"
      height="50"
      viewBox="0 0 56 40"
      aria-hidden="true"
      shape-rendering="crispEdges"
    >
      <ellipse cx="28" cy="36" rx="24" ry="2" fill="#0c0909" />
      {kind === 'elk' ? (
        <Elk />
      ) : kind === 'goat' ? (
        <Goat />
      ) : kind === 'boar' ? (
        <Boar />
      ) : (
        <Ox pack={kind === 'bison'} />
      )}
    </svg>
  );
}
