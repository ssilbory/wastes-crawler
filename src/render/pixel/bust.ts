// The 32-pixel frame both games' portraits are drawn on: string layers stamped in keyed inks.

export const BUST = 32;

export type Ink = Record<string, number>;

/** A blank frame in `ink`, which `ramp` adds to. Dots let the previous layer show through. */
export function bust(ink: Ink) {
  const pixels = new Uint8ClampedArray(BUST * BUST * 4);
  return {
    pixels,
    ramp(keys: string, values: readonly number[]) {
      [...keys].forEach((key, i) => (ink[key] = values[i] as number));
    },
    /** Lays rows from a corner, less any below the frame; `reverse` counts from the right. */
    stamp(x: number, y: number, rows: readonly string[], reverse = false) {
      rows.forEach((row, dy) => {
        for (let dx = 0; dx < row.length; dx++) {
          const key = row.charAt(dx);
          if (key === '.') continue;
          const color = ink[key] as number;
          const col = reverse ? BUST - 1 - x - dx : x + dx;
          const i = ((y + dy) * BUST + col) * 4;
          pixels[i] = color >> 16;
          pixels[i + 1] = (color >> 8) & 255;
          pixels[i + 2] = color & 255;
          pixels[i + 3] = 255;
        }
      });
    },
  };
}
