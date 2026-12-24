import './street-life.css';

type Point = { x: number; y: number };

export function Chimney({ x, y }: Point) {
  return (
    <g transform={`translate(${x} ${y})`} fill="#ffe3bf">
      <path class="hearth-smoke" opacity=".6" d="M-2 0v-3h2v-2h4v2H2v3z" />
      <path class="hearth-smoke plume" opacity=".34" d="M-1-2v-3h3v-2h5v3H4v2z" />
      <path class="hearth-smoke wisp" opacity=".22" d="M4-6v-2h5v-1h6v2h-5v1z" />
    </g>
  );
}

export function Lamplight({ x, y }: Point) {
  return (
    <g class="street-light" transform={`translate(${x} ${y})`}>
      <path fill="#ff9334" opacity=".16" d="M-8-3h3v-3H5v3h3v7H5v3H-5V4h-3z" />
      <path fill="#ffbd46" opacity=".25" d="M-4-2h8v5h-8z" />
      <path fill="#fffcca" d="M-1-2h2v3h-2z" />
    </g>
  );
}

export function InnSign() {
  return (
    <g transform="translate(91 29)">
      <path fill="#26192b" d="M-15-2H9v2h-24z M-13 6l6-6h3l-8 8z" />
      <g class="inn-sign">
        <path fill="#21182a" d="M-6 0h1v5h-1z M5 0h1v5H5z M-9 3H9v14H-9z" />
        <path fill="#9a4a37" d="M-8 4H8v12H-8z" />
        <path fill="#e59b47" d="M-7 4H7v1H-7z M-7 15H7v1H-7z M-4 8h7v6h-7z M3 9h3v4H3v-1h2v-2H3z" />
        <path fill="#fff2bc" d="M-5 7h2V6h4v1h2v2h-6v2h-2z M-2 10h1v3h-1z" />
      </g>
    </g>
  );
}

export function Traveler() {
  return (
    <g transform="translate(201 60)">
      <g class="gate-walker">
        <path fill="#492939" opacity=".64" d="M-7 0H5v1H-7z" />
        <path class="stride" fill="#21182b" d="M-2-4h3v2h-2v2h-3v-1h2z M1-3h2v2h2v1H1z" />
        <path class="stride rest" opacity="0" fill="#21182b" d="M-2-4h4v3h1v1h-4v-2h-1z" />
        <g class="walker-coat">
          <path fill="#261b30" d="M-3-12h1v-2h4v1h1v4H2v2h3v2H3v2h-7v-6h2v-1h-1z" />
          <path fill="#713244" d="M-3-9h4v2h-2v3h-5v-2h2z" />
          <path fill="#db6143" d="M-3-10h5v1h-5z M-5-6h1v2h-2v-1h1z" />
          <path fill="#ffbf75" d="M1-12h2v2H1z M4-7h1v1H4z" />
          <path fill="#42243a" d="M5-7h2v2H5z M4-5h4v4H4z" />
          <path fill="#ffae35" opacity=".34" d="M2-6h8v5H2z" />
          <path fill="#fff5a8" d="M5-5h2v3H5z" />
        </g>
      </g>
    </g>
  );
}

export function Pilgrim() {
  return (
    <g transform="translate(194 61)">
      <g class="cairn-pilgrim">
        <path fill="#100e20" opacity=".6" d="M-7-1H6v2H-7z" />
        <g fill="#191425">
          <path class="stride" d="M-4-5h3v5h-4v-2h1z M1-5h3v3H1z" />
          <path class="stride rest" opacity="0" d="M-4-5h3v3h-3z M1-5h3v3h1v2H1z" />
        </g>
        <path fill="#261a2c" d="M-8-15h2V0h-2z" />
        <path fill="#d29060" d="M-8-15h1v6h-1z" />
        <g class="walker-coat">
          <path fill="#1a1426" d="M-6-3v-3h1v-3h-3v-2h3l2-3v-4h2v-2h4v2h1v5l3 3v2H5v3h1v2z" />
          <path fill="#63304a" d="M-4-4l1-9h6l2 9z M-2-17l2-2h2l1 5h-5z" />
          <path fill="#ad4642" d="M-4-13h8v2H1v2h-3z M1-18h1v3h-2z M2-9l2 4H2z" />
          <path fill="#f39c53" d="M-3-12h6v1h-6z M3-10h3v1H3z M4-8h1v3H4z" />
          <path fill="#bdcada" d="M-2-18h2v1h-2z M-3-17h1v3h-1z M-5-12h2v1h-2z" />
          <path fill="#28182b" d="M-4-10h5v5h-5z M6-10h2v2h1v5H5v-5h1z" />
          <path fill="#926050" d="M-3-9h3v2h-3z" />
          <path fill="#ff932e" opacity=".35" d="M3-9h8v6H3z" />
          <path fill="#ffbc58" d="M6-8h2v4H6z" />
          <path fill="#fffbc3" d="M6-7h2v2H6z" />
        </g>
      </g>
    </g>
  );
}
