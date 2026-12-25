import { describe, expect, it } from 'vitest';
import { ItemIconSchema } from '../../../src/data/schemas/index.ts';
import { ICON, iconPixels, SPRITES } from '../../../src/render/pixel/items/item-icon.ts';
import { MARKER, placePixels } from '../../../src/render/pixel/items/places.ts';

const filled = (pixels: Uint8ClampedArray) => pixels.filter((_, i) => i % 4 === 3 && _).length;

describe('item icons', () => {
  it('draws every icon, each unlike the others, inside its tile', () => {
    const drawn = ItemIconSchema.options.map((icon) => {
      const pixels = iconPixels(icon);
      expect(pixels).toHaveLength(ICON * ICON * 4);
      expect(filled(pixels), icon).toBeGreaterThan(60);
      expect(new Set(new Uint32Array(pixels.buffer)).size, icon).toBeGreaterThanOrEqual(4);
      return pixels.join();
    });
    expect(new Set(drawn).size).toBe(ItemIconSchema.options.length);
  });

  it('draws only from the palette, in even rows', () => {
    for (const [icon, sprite] of Object.entries(SPRITES)) {
      const rows: readonly string[] = 'dye' in sprite ? sprite.rows : sprite;
      expect(new Set(rows.map((r) => r.length)).size, icon).toBe(1);
      expect(rows.length, icon).toBeLessThanOrEqual(ICON - 2);
      expect(rows[0]?.length, icon).toBeLessThanOrEqual(ICON - 2);
      const inked = rows.join('').replaceAll('.', '').length;
      expect(filled(iconPixels(icon as keyof typeof SPRITES)), icon).toBeGreaterThan(inked);
    }
  });

  it('marks magic and each quality differently, and leaves plain gear alone', () => {
    const plain = { quality: null, magic: false };
    const marks = [
      plain,
      { ...plain, magic: true },
      { ...plain, quality: 'mastercrafted' as const },
      { ...plain, quality: 'jury-rigged' as const },
      { quality: 'mastercrafted' as const, magic: true },
    ];
    expect(new Set(marks.map((m) => iconPixels('blade', m).join())).size).toBe(marks.length);
    expect(iconPixels('blade', plain)).toEqual(iconPixels('blade'));
  });
});

// tilePixels draws a key without an ink in pure black, which no ink is.
it('has an ink for every key of every icon, mark and marker', () => {
  const black = (pixels: Uint8ClampedArray<ArrayBuffer>) =>
    new Uint32Array(pixels.buffer).filter((color) => color === 0xff000000).length;
  for (const icon of ItemIconSchema.options)
    for (const quality of ['mastercrafted', 'jury-rigged'] as const)
      expect(black(iconPixels(icon, { quality, magic: true })), icon).toBe(0);
  for (const place of ['worn', 'readied', 'stowed', 'stash'] as const)
    expect(black(placePixels(place)), place).toBe(0);
});

it('draws a marker of its own for each place gear is carried', () => {
  const drawn = (['worn', 'readied', 'stowed', 'stash'] as const).map((place) => {
    const pixels = placePixels(place);
    expect(pixels).toHaveLength(MARKER * MARKER * 4);
    return pixels.join();
  });
  expect(new Set(drawn).size).toBe(4);
});
