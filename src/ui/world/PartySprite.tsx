import { useMemo } from 'preact/hooks';
import type { DayTint } from '../../render/hex-art.ts';
import type { PlaceArt } from '../../render/hex-view.ts';
import type { Point } from '../../render/map-course.ts';
import { ICONS, widthOf } from '../../render/pixel/bitmaps.ts';
import { cornerOf } from '../../render/pixel/blit.ts';
import { UNIT } from '../../render/pixel/hexgrid.ts';
import { overlandLight, travelerFrame } from '../../render/pixel/overland-marks.ts';
import { toURL } from './PixelLand.tsx';

/**
 * The party's pixel marker, centred on a point of the map and held to the land's pixels. Lit as it
 * would be at `home`, so its shading keeps still while it moves.
 */
export function PartySprite(props: {
  art: PlaceArt;
  at: Point;
  home?: Point;
  left?: boolean;
  lift?: number;
  tint?: DayTint | undefined;
}) {
  const { art, at, home = at, tint } = props;
  const pixel = (p: Point) => cornerOf(ICONS[art], p.x / UNIT, p.y / UNIT);
  const [here, base] = [pixel(at), pixel(home)];
  const sprite = useMemo(() => travelerFrame(art, base.x, base.y), [art, base.x, base.y]);
  const light = overlandLight(tint);
  const href = useMemo(() => toURL(sprite.frame, light), [sprite, light.tint, light.bright]);
  const x = sprite.left + here.x - base.x;
  const y = sprite.top + here.y - base.y - Math.round(props.lift ?? 0);
  const mirror = (2 * here.x + widthOf(ICONS[art])) * UNIT;
  return (
    <image
      class="pixel-party"
      href={href}
      x={x * UNIT}
      y={y * UNIT}
      width={sprite.frame.width * UNIT}
      height={sprite.frame.height * UNIT}
      preserveAspectRatio="none"
      transform={props.left ? `translate(${mirror} 0) scale(-1 1)` : undefined}
    />
  );
}
