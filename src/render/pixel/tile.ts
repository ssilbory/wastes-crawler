// A square tile with one small sprite centered on it, for both games' item icons.

/** Each row of keys is centered on its own, in the keyed inks; dots stay empty. */
export function tilePixels(
  size: number,
  rows: readonly string[],
  ink: Readonly<Record<string, number>>,
): Uint8ClampedArray<ArrayBuffer> {
  const pixels = new Uint8ClampedArray(size * size * 4);
  const top = Math.floor((size - rows.length) / 2);
  rows.forEach((row, y) => {
    const left = Math.floor((size - row.length) / 2);
    [...row].forEach((key, x) => {
      if (key === '.') return;
      const color = ink[key] as number;
      pixels.set(
        [color >> 16, (color >> 8) & 255, color & 255, 255],
        ((y + top) * size + x + left) * 4,
      );
    });
  });
  return pixels;
}
