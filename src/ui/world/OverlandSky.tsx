import { useMemo } from 'preact/hooks';
import type { DayTint } from '../../render/hex-art.ts';
import type { HexCell } from '../../render/hex-view.ts';
import {
  haloHaze,
  haloInk,
  hazeRGBA,
  MIST_LOOP,
  mistHaze,
  mistInk,
  townLights,
  type Haze,
  type HazeInk,
  type OverlandSky as Sky,
} from '../../render/overland-sky.ts';
import { UNIT } from '../../render/pixel/hexgrid.ts';
import { imageURL } from './pixel-raster.ts';
import './overland-sky.css';

const HALO = haloHaze();

/** A haze as an image, drawn again only when it or its ink changes. */
function useHaze(make: () => Haze, from: unknown[], ink: HazeInk | null, bands: boolean) {
  return useMemo(() => {
    if (!ink) return null;
    const haze = make();
    return imageURL(hazeRGBA(haze, ink, bands), haze.width, haze.height);
  }, [...from, ink?.color, ink?.opacity, bands]);
}

/**
 * What the hour and the weather lay over the overland's land (docs/presentation-plan.md, F6c): mist
 * drifting past, and the light of known towns on the ground. It goes under the fog of the unknown,
 * which hides whatever drifts past known land.
 */
export function OverlandSky(props: {
  cells: HexCell[];
  size: number;
  width: number;
  height: number;
  /** From `landSignature` (src/render/hex-view.ts). */
  signature: string;
  westUp: boolean;
  sky: Sky;
  tint: DayTint | undefined;
  /** Drawn as pixel art, on the map's pixels. */
  pixel: boolean;
}) {
  const { cells, size, width, height, westUp, sky, pixel } = props;
  const mist = useHaze(
    () => mistHaze(width, height, westUp),
    [width, height, westUp],
    sky.weather === 'mist' ? mistInk(props.tint) : null,
    pixel,
  );
  const halo = useHaze(() => HALO, [], sky.windows > 0 ? haloInk(sky.windows) : null, pixel);
  const across = Math.ceil(width / UNIT) * UNIT;
  const down = Math.ceil(height / UNIT) * UNIT;
  // Pixel art's fog has a ragged edge of its own, so its clip only stops the drift at the map's.
  const bounds = useMemo(
    () =>
      pixel
        ? `M0 0H${across}V${down}H0z`
        : cells
            .filter((c) => c.terrain)
            .map((c) => `M${c.points}z`)
            .join(''),
    [props.signature, across, down, pixel],
  );
  const loop = MIST_LOOP * UNIT;
  const snap = (v: number, side: number) => Math.round(v / UNIT - side / 2) * UNIT;
  return (
    <g class="overland-sky" aria-hidden="true" clip-path="url(#hm-sky)">
      <clipPath id="hm-sky">
        <path d={bounds} />
      </clipPath>
      {mist && (
        <image
          class="mist"
          href={mist}
          x={westUp ? 0 : -loop}
          width={across + (westUp ? 0 : loop)}
          height={down + (westUp ? loop : 0)}
          preserveAspectRatio="none"
        />
      )}
      {halo &&
        townLights(cells, size, westUp).map(({ key, x, y }) => (
          <image
            key={key}
            class="town-halo"
            href={halo}
            x={snap(x, HALO.width)}
            y={snap(y, HALO.height)}
            width={HALO.width * UNIT}
            height={HALO.height * UNIT}
          />
        ))}
    </g>
  );
}
