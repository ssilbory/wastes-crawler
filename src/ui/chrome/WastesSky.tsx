import './wastes-atmosphere.css';

// The driving budget also serves as the clock. Camping resets it to morning.
export function drivingLight(elapsed: number, budget: number) {
  const t = elapsed / budget;
  if (t < 0.25) return 'morning';
  if (t < 0.75) return 'midday';
  return t < 1 ? 'dusk' : 'night';
}

type Light = ReturnType<typeof drivingLight>;

const sky = {
  morning: ['#333651', '#d26c51', '#ffca76'],
  midday: ['#1b4760', '#679aa3', '#eed5a0'],
  dusk: ['#261c41', '#9d3b52', '#ff773d'],
  night: ['#0c112a', '#263461', '#597c94'],
};

function Storm() {
  return (
    <g class="wc-storm">
      <path fill="#35314a" opacity=".55" d="M92 27h88l-17 20H76z" />
      <path
        stroke="#bfa8ba"
        opacity=".42"
        d="M99 30l-9 12m15-8-6 8m19-11-12 16m16-11-5 7m24-11-11 15m19-12-6 9m22-11-8 11"
      />
      <path
        fill="#98839a"
        d="M68 25h10v-4h12v-4h14v-5h9V9h15v2h7v5h13v-2h16v4h10v4h18v4h-12v4H78v-2H68z"
      />
      <path
        fill="#4b405b"
        d="M70 26h19v-4h18v-6h8v-5h12v2h6v5h12v4h10v-6h8v4h9v4h13v4h-7v3H90v-2H70z"
      />
      <path fill="#302d45" d="M91 29h13v-4h11v-4h18v3h13v3h19v-3h7v5h-5v3h-20v2h-19v-3H91z" />
    </g>
  );
}

/** A fixed skyline behind the scrollable chart, independent of unexplored map data. */
export function WastesSky({ light, day }: { light: Light; day: number }) {
  const [zenith, haze, rim] = sky[light];
  const night = light === 'night';
  return (
    <div class="wastes-sky" aria-hidden="true">
      <svg viewBox="0 0 600 64" preserveAspectRatio="xMinYMin slice" shape-rendering="crispEdges">
        <defs>
          <linearGradient id="wc-sky" x2="0" y2="1">
            <stop stop-color={zenith} />
            <stop offset=".53" stop-color={haze} />
            <stop offset=".78" stop-color={rim} />
          </linearGradient>
          <radialGradient id="wc-sun">
            <stop stop-color={night ? '#b6edff' : '#fff9a1'} stop-opacity=".7" />
            <stop offset="1" stop-color={rim} stop-opacity="0" />
          </radialGradient>
          <pattern id="wc-ridge" width="212" height="64" patternUnits="userSpaceOnUse">
            <path
              fill={zenith}
              opacity=".58"
              d="M0 44h11v-5h5v-3h9v2h4v5h11v3h23v-2h13v-2h5v-6h3v-1h6v6h4v2h14v3h24v-3h7v-7h4v-5h16v1h4v9h7v3h7v3h13v-4h5v-7h11v8h6v20H0z"
            />
            <path
              fill="#292536"
              d="M0 44h8v2h8v3h12v-3h4v-2h5v-6h2v-7h4v8h2v6h5v3h8v2h24v-2h5v-2h9v-4h7v-5h4v3h2v-9h2v10h3v4h6v2h9v2h17v-3h8v-3h15v-3h6v-3h2v-8h3v8h4v6h4v4h15v-3h9v20H0z"
            />
            <path
              fill="#161e26"
              d="M0 48h18v2h7v2h16v-2h6v2h14v2h19v-2h13v-3h8v-3h7v1h5v3h8v2h24v-2h12v-3h9v-2h6v2h6v3h20v-2h14v16H0z"
            />
            <path
              fill="#292536"
              d="M40 31v-6h1v6zM38 28h5v1h-5zM105 37v-3h1v3zM152 44v-6h2v6zM165 41v-6h3v6z"
            />
            <path
              fill={rim}
              d="M43 34h1v5h-1zM109 29h2v1h-2zM177 27h3v1h-3zM95 45h2v1h-2zM103 42h1v1h-1z"
            />
            {night && (
              <path
                fill="#ffc16f"
                d="M38 43h2v1h-2zM41 43h1v1h-1zM41 40h1v1h-1zM104 38h1v1h-1zM110 43h2v1h-2zM161 44h2v1h-2zM176 40h1v1h-1zM179 40h1v1h-1z"
              />
            )}
          </pattern>
        </defs>
        <rect width="600" height="64" fill="url(#wc-sky)" />
        {night && (
          <path
            fill="#bbdcef"
            d="M12 18h1v1h-1zM35 28h1v1h-1zM72 9h1v1h-1zM84 20h1v1h-1zM103 6h1v1h-1zM126 22h1v1h-1zM154 13h1v1h-1zM202 15h1v1h-1zM232 18h1v1h-1zM251 7h1v1h-1zM288 28h1v1h-1zM312 16h1v1h-1zM340 10h1v1h-1zM386 22h1v1h-1zM454 8h1v1h-1z"
          />
        )}
        <g class="wc-orbit">
          <g transform={light === 'midday' ? 'translate(70 31)' : 'translate(56 37)'}>
            <circle r="36" fill="url(#wc-sun)" />
            <circle r={night ? 6 : 9} fill={night ? '#cdf6ff' : '#fff5bc'} />
            {night && <path fill="#91bbda" d="M-4-2h2v2h-2zM1 2h2v1H1zM2-3h1v1H2z" />}
          </g>
        </g>
        <path
          fill={rim}
          opacity=".65"
          d="M0 27h26v1H0zM22 32h16v1H22zM39 39h27v1H39zM56 42h26v1H56zM86 25h42v1H86zM160 17h34v1h-34zM208 32h44v1h-44zM257 26h17v1h-17zM294 21h53v1h-53zM348 32h27v1h-27zM391 26h44v1h-44zM469 17h38v1h-38z"
        />
        {day % 3 === 2 && <Storm />}
        <rect width="600" height="64" fill="url(#wc-ridge)" />
      </svg>
    </div>
  );
}
