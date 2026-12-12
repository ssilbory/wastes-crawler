import { lampLight, lateralAt, type Lamp } from './dungeon-lamps.ts';
import { darkness, type LightView } from './dungeon-light.ts';
import type { PortraitFigure } from './encounter-portrait.ts';
import { hex } from './pixel/palette.ts';

/** Shade the supplied RGBA copy and find the bottom of the artwork inside its transparent border. */
export function lightPortrait(
  pixels: Uint8ClampedArray,
  foe: PortraitFigure,
  light: LightView,
  lamps: readonly Lamp[],
): number {
  const { size, depth, x } = foe;
  const lamp = lampLight(lamps, depth, lateralAt(x + size / 2, depth));
  const brightness = 1.08 - darkness(light, depth) * 0.76 + lamp * 0.36;
  const [r, g, b] = hex(light.tint).map(
    (c) => brightness * (1 - light.tintOpacity * (1 - c / 255)),
  ) as [number, number, number];
  let bottom = 0;
  for (let y = 0; y < size; y++) {
    const level = 1.1 - (0.23 * y) / size;
    for (let i = y * size * 4; i < (y + 1) * size * 4; i += 4) {
      if ((pixels[i + 3] as number) < 100) continue;
      bottom = y + 1;
      pixels[i] = (pixels[i] as number) * r * level;
      pixels[i + 1] = (pixels[i + 1] as number) * g * level;
      pixels[i + 2] = (pixels[i + 2] as number) * b * level;
    }
  }
  return bottom;
}
