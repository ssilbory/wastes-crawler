import { Cart, Cottage, Hills, Post, Road, Sky } from './StreetPieces.tsx';
import { Lamplight } from './StreetLife.tsx';

function Pines({ x, y }: { x: number; y: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        fill="#213039"
        d="M0 0l7-14H4l5-8H6l6-13 6 13h-3l6 9h-4l6 13z M17 0l7-11h-3l6-8h-3l6-10 5 10h-2l6 9h-3L43 0z M9-2h5v6H9z M27-2h5v6h-5z"
      />
      <path fill="#4a6458" d="M3-9l7-7-3 6z M10-27l2-6 1 6z M25-13l4-6 2 3z M29-7l6-3 2 4z" />
    </g>
  );
}

export function Vale() {
  return (
    <>
      <Sky x={135} y={17} colors={['#5a6b82', '#ffe8b9', '#fffbd7']} />
      <path
        fill="#8c8a90"
        d="M0 12l46-7 27 21 14-14 23 17 12-6 14 8 13-7 10 5 25-21 20 22 10-9 18 10 18-18 12 8 17-18 41 20v50H0z"
      />
      <path
        fill="#f2d9ba"
        d="M184 8l-17 14 14-7-2 7 7-8 7 7z M87 12l-10 10 10-4 6 3z M249 13l-14 14 15-8 3 3z"
      />
      <path
        fill="#515871"
        d="M0 0h34l21 14 8-4 18 20 15-8 21 13 21 5 20-9 9 2 20-12 12 13 33 5 23-10 28-24 9 9 14-11 14 5v64H0z"
      />
      <path
        fill="#b0b0af"
        d="M63 10 47 28l15-9-4 10 10-10 7 4z M283 5l-19 18 15-8-2 7 9-10 6 2z M306 3l-10 10 11-5 8 6z"
      />
      <path
        fill="#d6c5af"
        opacity=".72"
        d="M44 32h63v-2h15v3h62v3H44z M153 39h78v-3h20v-2h41v6H153z"
      />
      {/* Harrowmere lies across the vale, beyond the town roofs. */}
      <path
        fill="#3d4055"
        d="M174 41h13v-5h4v-5h3v6h6v-4h5V13h-2v-4h3v2h3V8h3v3h3V9h3v4h-2v20h5v-9h3v9h3v-3h3v7h12v7h-68z"
      />
      <path
        fill="#ce9978"
        d="M205 14h2v17h-2z M210 16h1v2h-1z M210 21h1v2h-1z M210 26h1v2h-1z M221 27h1v5h-1z"
      />
      <path fill="#2c3848" d="M0 32l109 7 62 6 51-5 98-7v39H0z" />
      <Pines x={85} y={48} />
      <Pines x={274} y={42} />
      <Road />
      <Cottage x={170} y={44} scale={0.55} flip />
      <Cottage x={217} y={45} scale={0.55} />
      <Cottage x={122} y={42} scale={0.95} flip roof="#703743" smoke />
      <Cottage x={248} y={40} scale={0.98} roof="#713845" />
      <Cottage x={-9} y={32} scale={1.6} roof="#53455a" />
      <Cottage x={319} y={46} scale={1.16} flip smoke roof="#653444" />
      <Post x={167} y={34} />
      <Post x={239} y={37} />
    </>
  );
}

export function Caravan() {
  return (
    <>
      <Sky colors={['#4f7281', '#ffbe78', '#fffabd']} x={139} y={17} />
      <Hills far="#90726a" near="#61555b" />
      <Road />
      <Cottage x={91} y={37} scale={0.88} smoke />
      <Cottage x={63} y={34} flip scale={1.29} />
      <Cottage x={275} y={31} scale={1.32} flip roof="#49686b" />
      <path
        fill="#322335"
        d="M135 35h49v3h-49z M138 35h3v25h-3z M177 35h3v25h-3z M134 49h50v11h-50z M242 30h71v3h-71z M245 31h4v30h-4z M305 32h5v31h-5z"
      />
      <path fill="#b4493d" d="M129 37l10-13h37l13 13v5h-60z M236 36l15-16h50l17 16v4h-82z" />
      <path
        fill="#ffd481"
        d="M144 24h7l-4 18h-10z M156 24h6l2 18h-10z M168 24h5l9 18h-9z M258 20h8l-7 20h-13z M272 20h8l3 20h-14z M287 20h8l14 20h-13z"
      />
      <path
        fill="#c87b47"
        d="M133 49h51v2h-51z M145 46h12v3h-12z M241 54h79v10h-79z M280 44h20v9h-20z"
      />
      <path fill="#576d57" d="M159 46h9v3h-9z M270 49h9v5h-9z" />
      <Post x={207} y={32} />
      <Cart x={253} y={58} />
      <Cart x={301} y={63} />
    </>
  );
}

export function Workshops() {
  return (
    <>
      <Sky x={97} y={22} colors={['#403850', '#f3ac87', '#ffcd88']} />
      <Hills far="#8c5964" near="#50384a" />
      <Cottage x={32} y={30} smoke />
      <Cottage x={75} y={32} smoke />
      <Cottage x={145} y={32} scale={0.85} flip />
      <Cottage x={248} y={32} smoke />
      <path
        fill="#473444"
        d="M0 30h42v-5h10v5h11v-5h9v6h9v-4h10v8h23v6h33v14H0z M253 39h23v-8h12v-7h10v7h10v-9h12v33h-67z"
      />
      <Road />
      <Cottage x={137} y={44} flip scale={1.24} roof="#456167" smoke />
      <Cottage x={252} y={44} scale={1.3} roof="#546164" smoke />
      <path
        fill="#302433"
        d="M172 10h11v49h-11z M144 15h121v6H144z M176 18h7l20 34h-7z M153 20h6l-23 33h-6z M243 18h2v19h-2z M224 19h2v18h-2z M219 36h32v9h-32z"
      />
      <path fill="#ca8154" d="M144 15h122v2H144z M175 10h2v42h-2z M220 37h29v2h-29z" />
      <circle cx="178" cy="24" r="16" fill="#201b2b" />
      <circle cx="178" cy="24" r="13" fill="#b36a43" />
      <circle cx="178" cy="24" r="10" fill="#463241" />
      <path fill="#eda257" d="M176 13h4v22h-4z M167 22h22v4h-22z" />
      <Cart x={240} y={60} />
      <Post x={150} y={35} />
    </>
  );
}

export function Lanterns() {
  return (
    <>
      <Sky x={211} y={20} colors={['#211f46', '#be6474', '#fff6c0']} />
      <Hills far="#764762" near="#423653" />
      <Road />
      <Cottage x={63} y={39} scale={1.26} />
      <Cottage x={253} y={40} scale={1.21} />
      <Cottage x={142} y={43} scale={0.65} />
      <Cottage x={220} y={45} scale={0.56} />
      <path
        fill="#20182f"
        d="M110 8h4v55h-4z M269 8h4v55h-4z M0 27l110-16v2L0 29z M111 11l78 16 82-16v2l-82 16-78-16z"
      />
      {[
        [49, 25],
        [84, 20],
        [128, 20],
        [151, 25],
        [173, 29],
        [196, 32],
        [220, 27],
        [244, 22],
        [263, 18],
      ].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <path fill="#341d31" d="M-1-6h2v3H4v7H-4v-7h3z" />
          <path fill="#df5428" d="M-3-3h6v6h-6z" />
          <Lamplight x={0} y={0} />
        </g>
      ))}
      <Post x={170} y={38} />
      <Post x={252} y={39} />
    </>
  );
}

export function Ferry() {
  return (
    <>
      <Sky colors={['#394852', '#c5ba74', '#ffeab1']} x={186} y={21} />
      <Hills far="#707859" near="#455944" />
      <path
        fill="#273f3c"
        d="M0 25h8v-9h8v9h7v4h40v-7h10v6h53v7h18v-7h9v-5h4v12h105v-9h16v-8h21v11h21v22H0z"
      />
      <path fill="#345753" d="M0 41h320v31H0z" />
      <path
        fill="#748f73"
        d="M122 42h146v2H122z M147 47h79v2h-79z M171 54h133v2H171z M187 60h87v2h-87z M239 65h81v2h-81z"
      />
      <path
        fill="#efc97d"
        d="M173 42h27v1h-27z M177 48h30v1h-30z M173 54h19v1h-19z M185 59h19v2h-19z"
      />
      <path
        fill="#241f29"
        d="M0 41h141v4H0z M66 42h5v19h-5z M84 43h5v18h-5z M128 42h5v16h-5z M247 40h73v4h-73z M258 43h4v12h-4z M295 43h4v13h-4z"
      />
      <Cottage x={20} y={26} roof="#897140" />
      <Cottage x={135} y={30} flip scale={0.84} roof="#897140" />
      <Cottage x={251} y={29} scale={0.85} roof="#836944" />
      <path
        fill="#281f29"
        d="M165 48l14 4h51l9-6-7 12h-58z M206 29h2v23h-2z M208 30l22 19h-21z M191 31h2l-12 33h-2z M0 54h148l55 18H0z"
      />
      <path fill="#cf8d59" d="M172 51h61v2h-61z M210 34l16 13h-16z M94 55h50l44 14h-14z" />
      <Post x={149} y={32} />
      <path fill="#182e2c" d="M276 72l-7-17 9 10 3-16 4 16 8-11-3 11 11-6 1 8 4-15 5 11 9-18v27z" />
    </>
  );
}

export function Bakery() {
  return (
    <>
      <Sky colors={['#498d91', '#fadc95', '#fff4b5']} x={103} y={16} />
      <Hills far="#909360" near="#516549" />
      <Pines x={103} y={47} />
      <Pines x={270} y={45} />
      <Road />
      <Cottage x={89} y={38} flip scale={1.3} roof="#6a6041" />
      <Cottage x={141} y={41} scale={0.68} />
      <Cottage x={302} y={35} flip scale={1.39} smoke />
      <path
        fill="#382634"
        d="M186 17h5v44h-5z M258 17h5v44h-5z M181 18h87v4h-87z M182 46h85v15h-85z"
      />
      <path fill="#ba5839" d="M177 33l11-14h71l13 14v3h-95z" />
      <path
        fill="#ffe1a0"
        d="M196 19h8l-3 17h-12z M215 19h8v17h-11z M234 19h8l4 17h-10z M249 19h7l10 17h-10z"
      />
      <path fill="#c88648" d="M182 47h85v3h-85z M189 53h70v2h-70z" />
      {[194, 211, 228, 245].map((x) => (
        <g key={x} transform={`translate(${x} 46)`}>
          <path fill="#da8639" d="M0 0v-4l3-3h7l3 3v4z" />
          <path fill="#ffe3a2" d="M3-7h8v1H3z M5-6h2l-1 3H4z M9-6h2l-1 3H8z" />
        </g>
      ))}
      <Post x={166} y={36} />
    </>
  );
}
