import { paperGrain } from '../../render/paper-grain.ts';

const GRAIN = paperGrain(97, 90, 14);

/**
 * The overland map's glyphs and icons as SVG symbols, drawn in ink on parchment
 * (docs/presentation-plan.md, V2). Each sits in a 2 by 2 box centred on the origin; src/render/
 * hex-art.ts says where each terrain glyph goes, and HexMap.tsx places the icons. Glyphs are lit
 * from the north-west, as on a chart: a lit side, a shaded side, and a shadow on the ground (V7).
 */
export function HexArtDefs() {
  return (
    <defs>
      <pattern id="hm-grain" width={GRAIN.tile} height={GRAIN.tile} patternUnits="userSpaceOnUse">
        <path class="speck" d={GRAIN.specks} />
        <path class="fibre" d={GRAIN.fibres} />
      </pattern>
      <filter id="hm-fog" x="-5%" y="-5%" width="110%" height="110%">
        <feGaussianBlur stdDeviation="3" />
      </filter>
      <radialGradient id="hm-paper" cx="0.5" cy="0.5" r="0.75">
        <stop offset="0.55" stop-color="#e9dbb4" />
        <stop offset="1" stop-color="#c9b483" />
      </radialGradient>

      <symbol id="hg-plains" viewBox="-1 -1 2 2" class="hex-glyph">
        <path d="M-0.7,0.4l0.12,-0.45M-0.48,0.4v-0.6M-0.26,0.4l-0.12,-0.45M0.2,0.4l0.1,-0.4M0.42,0.4v-0.55M0.64,0.4l-0.1,-0.4" />
      </symbol>
      <symbol id="hg-forest" viewBox="-1 -1 2 2" class="hex-glyph">
        <ellipse class="cast" cx="0.22" cy="0.9" rx="0.5" ry="0.11" />
        <path class="trunk" d="M0,0.2V0.9" />
        <circle class="leaf" cx="0" cy="-0.2" r="0.55" />
        <path class="shade" d="M0.39,-0.59A0.55,0.55 0 0 1 -0.39,0.19A0.8,0.8 0 0 0 0.39,-0.59Z" />
        <circle class="lit" cx="-0.2" cy="-0.42" r="0.15" />
        <circle class="outline" cx="0" cy="-0.2" r="0.55" />
      </symbol>
      <symbol id="hg-deep-forest" viewBox="-1 -1 2 2" class="hex-glyph">
        <ellipse class="cast" cx="0.25" cy="0.9" rx="0.5" ry="0.1" />
        <path class="trunk" d="M0,0.5V0.9" />
        <path class="pine" d="M0,-0.95L0.6,0.55H-0.6Z" />
        <path class="shade" d="M0,-0.95L0.6,0.55H0.05Z" />
        <path class="outline" d="M0,-0.95L0.6,0.55H-0.6Z" />
      </symbol>
      <symbol id="hg-hills" viewBox="-1 -1 2 2" class="hex-glyph">
        <path class="hill" d="M-0.95,0.45Q0,-0.75 0.95,0.45Z" />
        <path class="shade" d="M0,-0.15Q0.55,-0.12 0.95,0.45H0.12Q0.18,0.1 0,-0.15Z" />
        <path class="lit" d="M-0.62,0.22Q-0.42,-0.04 -0.16,-0.1" />
        <path class="outline" d="M-0.95,0.45Q0,-0.75 0.95,0.45Z" />
        <path d="M0.15,-0.05q0.2,0.15 0.3,0.4M0.35,-0.0q0.15,0.12 0.2,0.3" />
      </symbol>
      <symbol id="hg-mountains" viewBox="-1 -1 2 2" class="hex-glyph">
        <path class="rock" d="M-0.95,0.8L-0.1,-0.9L0.28,-0.2L0.5,-0.5L0.95,0.8Z" />
        <path class="shade" d="M-0.1,-0.9L0.05,0.8H0.95L0.5,-0.5L0.28,-0.2Z" />
        <path class="snow" d="M-0.33,-0.44L-0.1,-0.9L0.12,-0.46L0,-0.36L-0.12,-0.5Z" />
      </symbol>
      <symbol id="hg-peaks" viewBox="-1 -1 2 2" class="hex-glyph">
        <path class="rock" d="M-0.95,0.85L-0.05,-0.95L0.95,0.85Z" />
        <path class="shade" d="M-0.05,-0.95L0.1,0.85H0.95Z" />
        <path class="snow" d="M-0.42,-0.1L-0.05,-0.95L0.32,-0.1L0.1,0.02L-0.05,-0.18L-0.22,0.02Z" />
      </symbol>
      <symbol id="hg-swamp" viewBox="-1 -1 2 2" class="hex-glyph">
        <path class="water" d="M-0.8,0.55h0.5M-0.1,0.55h0.8M-0.5,0.8h0.9" />
        <path d="M-0.35,0.45v-0.7M0,0.45v-0.95M0.32,0.45v-0.6" />
        <path class="reed" d="M0,-0.5v-0.25M-0.35,-0.25v-0.18" />
      </symbol>
      <symbol id="hg-badlands" viewBox="-1 -1 2 2" class="hex-glyph">
        <path class="mesa" d="M-0.95,0.55L-0.62,-0.2H0.5L0.88,0.55Z" />
        <path class="shade" d="M0.5,-0.2L0.88,0.55H0.42L0.3,-0.2Z" />
        <path class="outline" d="M-0.95,0.55L-0.62,-0.2H0.5L0.88,0.55Z" />
        <path d="M-0.5,0.05h0.9M-0.2,-0.2l0.08,0.75M0.25,-0.2l-0.06,0.4" />
      </symbol>
      <symbol id="hg-desert" viewBox="-1 -1 2 2" class="hex-glyph">
        <path d="M-0.75,0.3q0.2,-0.18 0.4,0t0.4,0M0.0,-0.15q0.2,-0.18 0.4,0t0.35,0" />
        <circle class="pebble" cx="-0.15" cy="0.55" r="0.08" />
      </symbol>
      <symbol id="hg-dunes" viewBox="-1 -1 2 2" class="hex-glyph">
        <path class="dune" d="M-0.95,0.5Q-0.35,-0.55 0.25,0.1Q0.6,-0.3 0.95,0.5Z" />
        <path
          class="shade"
          d="M-0.35,-0.2Q-0.1,0.1 -0.2,0.5H0.4Q0.3,0.25 0.25,0.1Q-0.05,-0.18 -0.35,-0.2Z"
        />
        <path class="outline" d="M-0.95,0.5Q-0.35,-0.55 0.25,0.1Q0.6,-0.3 0.95,0.5Z" />
        <path d="M-0.35,-0.2Q-0.1,0.1 -0.2,0.5" />
      </symbol>
      <symbol id="hg-salt-flats" viewBox="-1 -1 2 2" class="hex-glyph">
        <path
          class="salt"
          d="M-0.7,0.1l0.35,-0.25l0.35,0.25l0.35,-0.25l0.35,0.25M-0.5,0.45l0.3,0.2l0.3,-0.2"
        />
      </symbol>
      <symbol id="hg-oasis" viewBox="-1 -1 2 2" class="hex-glyph">
        <ellipse class="pool" cx="0" cy="0.55" rx="0.75" ry="0.25" />
        <path class="trunk" d="M-0.25,0.45Q-0.3,-0.1 -0.1,-0.5M0.3,0.45Q0.35,0 0.2,-0.35" />
        <path
          class="frond"
          d="M-0.1,-0.5l-0.45,0.15M-0.1,-0.5l0.4,0.1M-0.1,-0.5l-0.15,0.35M0.2,-0.35l0.4,0.15M0.2,-0.35l-0.35,0.05"
        />
      </symbol>
      <symbol id="hg-lake" viewBox="-1 -1 2 2" class="hex-glyph">
        <path
          class="water"
          d="M-0.6,-0.25q0.15,-0.14 0.3,0t0.3,0t0.3,0t0.3,0M-0.45,0.2q0.15,-0.14 0.3,0t0.3,0t0.3,0"
        />
      </symbol>
      <symbol id="hg-river" viewBox="-1 -1 2 2" class="hex-glyph">
        <path class="water" d="M-0.6,0q0.15,-0.16 0.3,0t0.3,0t0.3,0t0.3,0" />
      </symbol>
      <symbol id="hg-ford" viewBox="-1 -1 2 2" class="hex-glyph">
        <circle class="stone" cx="-0.55" cy="0.3" r="0.13" />
        <circle class="stone" cx="-0.18" cy="0.1" r="0.13" />
        <circle class="stone" cx="0.18" cy="-0.1" r="0.13" />
        <circle class="stone" cx="0.55" cy="-0.3" r="0.13" />
      </symbol>

      <symbol id="hi-town" viewBox="0 0 20 20">
        <g stroke="#301e17" stroke-width="1.15" stroke-linejoin="round">
          <path fill="#ccac78" d="M3 17V10L10 5L17 10V17Z" />
          <path fill="#a43723" d="M2 10L10 4L18 10Z" />
          <path fill="#ffe2aa" d="M1.5 6h5v11h-5zM13.5 6h5v11h-5z" />
          <path fill="#cf4429" d="M.6 7 4 1l3.4 6ZM12.6 7 16 1l3.4 6Z" />
          <path fill="#281811" d="M8 17v-3a2 2 0 0 1 4 0v3Z" />
          <path d="M4 9v3m12-3v3M1 17h18" />
        </g>
      </symbol>
      <symbol id="hi-town-lights" viewBox="0 0 20 20">
        <path
          fill="#1d2a4a"
          fill-opacity="0.45"
          d="M2.1 7.6h3.8v8.8H2.1zM14.1 7.6h3.8v8.8h-3.8zM7 10.6h6v5.8H7z"
        />
        <path fill="#ffb13d" d="M8.5 16.5V14a1.5 1.5 0 0 1 3 0v2.5Z" />
        <path stroke="#ffd54a" stroke-width="1.5" d="M4 8.8v3.4m12-3.4v3.4" />
      </symbol>
      <symbol id="hi-dungeon" viewBox="0 0 20 20">
        <path fill="#ada99b" stroke="#2d2521" stroke-width="1.4" d="M1 17V9A9 8 0 0 1 19 9V17Z" />
        <path fill="#171319" d="M5 17V9A5 4.5 0 0 1 15 9V17Z" />
        <path stroke="#534739" stroke-width="1" d="M1 10H5M15 10H19M10 1V5M3 4L6 6.5M17 4L14 6.5" />
        <path stroke="#b1a18d" stroke-width="1.5" d="M7.5 11H12.5M6 14H14" />
        <path stroke="#f7e3c6" stroke-width="1.6" d="M4 17H16" />
      </symbol>
      <symbol id="hi-grove" viewBox="-1 -1 2 2">
        <circle class="ring" cx="0" cy="0" r="0.9" />
        <path class="tree" d="M-0.42,0.4L-0.42,-0.05M0.42,0.4L0.42,-0.05M0,0.55V0.1" />
        <circle class="crown" cx="-0.42" cy="-0.2" r="0.26" />
        <circle class="crown" cx="0.42" cy="-0.2" r="0.26" />
        <circle class="crown" cx="0" cy="-0.05" r="0.3" />
      </symbol>
      <symbol id="hi-lair" viewBox="-1 -1 2 2">
        <path class="den" d="M-0.9,0.75Q-0.75,-0.7 0,-0.75Q0.75,-0.7 0.9,0.75Z" />
        <path class="mouth" d="M-0.4,0.75Q-0.35,0.05 0,0.05Q0.35,0.05 0.4,0.75Z" />
        <path class="bones" d="M-0.7,0.85L-0.2,0.6M0.25,0.6L0.7,0.85" />
      </symbol>
      <symbol id="hi-camp" viewBox="-1 -1 2 2">
        <path class="tent" d="M-0.85,0.8L0,-0.75L0.85,0.8Z" />
        <path class="flap" d="M-0.2,0.8L0,0.25L0.2,0.8Z" />
        <path class="pole" d="M0,-0.75V-0.95" />
      </symbol>
      <symbol id="hi-wreck" viewBox="-1 -1 2 2">
        <path class="body" d="M-0.9,0.45V0Q-0.55,-0.1 -0.4,-0.45H0.35L0.6,0L0.9,0.1V0.45Z" />
        <path class="glass" d="M-0.3,-0.35H0.25L0.4,-0.05H-0.45Z" />
        <circle class="wheel" cx="-0.5" cy="0.5" r="0.22" />
        <circle class="wheel" cx="0.5" cy="0.5" r="0.22" />
      </symbol>
      <symbol id="hi-exit" viewBox="-1 -1 2 2">
        <path class="post" d="M-0.55,0.95V-0.6" />
        <path class="sign" d="M-0.75,-0.65H0.5L0.9,-0.3L0.5,0.05H-0.75Z" />
      </symbol>
      <symbol id="hi-party" viewBox="0 0 20 20">
        <g stroke="#240f0c" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.25">
          <path fill="none" stroke-width="2" d="M8 14L6 18H4M10 14L12 18H14M16 5V18" />
          <path fill="#e33526" d="M3 15L6 7Q3 2 9 1Q14 2 12 7L15 10L13 12L11 11L12 15Q8 13 3 15Z" />
          <path fill="#ffcb7b" d="M8 5L12 4L11 8L8 7Z" />
          <path fill="#ffc744" d="M6 8H10L8 10Z" />
          <circle cx="16" cy="5" r="1.6" fill="#ffcd59" />
        </g>
      </symbol>
      <symbol id="hi-rider" viewBox="0 0 20 20">
        <g stroke="#240f0c" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.25">
          <path fill="none" stroke-width="2" d="M4.5 13V18.5M7 13V17.5M12.5 13V17.5M14.5 13V18.5" />
          <path fill="none" stroke-width="2.2" d="M3 11Q.8 12 1.2 16" />
          <path
            fill="#a8713f"
            d="M2.5 10.5Q4 9 8 9.5L12 9.5L14.5 4.5L15.5 2.5L16.5 4L19.3 7L18.2 8.8L16 8.2L15.5 14H4Q2 13 2.5 10.5Z"
          />
          <path
            fill="#e33526"
            d="M3 12L4.5 5.5Q5 1.5 8.5 1Q11.5 2 10.5 5.5L12 8.5L9.5 9L10 12.5Q6 10.5 3 12Z"
          />
          <path fill="#ffcb7b" d="M7.5 4L11 3.5L10 6.5L7.5 6Z" />
        </g>
      </symbol>
      <symbol id="hi-coach" viewBox="0 0 20 20">
        <g stroke="#240f0c" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.25">
          <path fill="#7a4a2a" d="M5 4V2H10V4Z" />
          <path fill="#a8713f" d="M2.5 5H14.5V13H2.5Z" />
          <path fill="#ffc744" d="M1 4H16V6H1Z" />
          <path fill="#ffe9b8" d="M4.5 7.5H8V10.5H4.5Z" />
          <path fill="none" d="M10 6V13M14.5 10H18.5V13M18.5 10V7" />
          <path fill="#5a3520" d="M1 12.5H19V14.5H1Z" />
          <circle cx="4.5" cy="15.5" r="3.4" fill="#d6c7a4" />
          <circle cx="14.5" cy="15.5" r="3.4" fill="#d6c7a4" />
          <path stroke-width=".9" d="M4.5 12.5V18.5M1.5 15.5H7.5M14.5 12.5V18.5M11.5 15.5H17.5" />
        </g>
      </symbol>
      <symbol id="hi-rumor" viewBox="0 0 12 12">
        <circle cx="6" cy="6" r="5.25" fill="#ffe093" stroke="#362012" stroke-width="1.3" />
        <path
          fill="none"
          stroke="#362012"
          stroke-width="1.65"
          d="M4 4.6C4 1.8 8.2 1.8 8.2 4.4C8.2 6 6 5.4 6 7.2M6 8.1V9.65"
        />
      </symbol>
      <symbol id="hi-quest" viewBox="0 0 12 12">
        <path fill="#602292" stroke="#28113c" stroke-width="1" d="M6 .6 11.4 6 6 11.4 .6 6Z" />
        <path stroke="#fff5d5" stroke-width="1.8" d="M6 2.6V7M6 7.9V9.4" />
      </symbol>
      <symbol id="hi-bridge" viewBox="-1 -1 2 2">
        <path class="deck" d="M-0.95,-0.24H0.95V0.24H-0.95Z" />
        <path class="planks" d="M-0.6,-0.24V0.24M-0.25,-0.24V0.24M0.1,-0.24V0.24M0.45,-0.24V0.24" />
        <path class="rail" d="M-1,-0.32H1M-1,0.32H1" />
      </symbol>
      <symbol id="hi-compass" viewBox="-1 -1 2 2">
        <circle class="ring" cx="0" cy="0.2" r="0.55" />
        <path class="point dark" d="M0,-0.5L0.13,0.2H-0.13Z" />
        <path class="point light" d="M0,0.9L-0.13,0.2H0.13Z" />
        <path class="point light" d="M-0.7,0.2L0,0.07V0.33Z" />
        <path class="point dark" d="M0.7,0.2L0,0.33V0.07Z" />
        <text class="north" x="0" y="-0.56" text-anchor="middle">
          N
        </text>
      </symbol>
    </defs>
  );
}
