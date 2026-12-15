import { expect, it } from 'vitest';
import { inventoryPixels, TILE, type InventoryIcon } from '../../../src/render/pixel/inventory.ts';

it('draws distinct, transparent inventory sprites with a complete palette', () => {
  const icons: InventoryIcon[] = [
    'armor',
    'deck',
    'stick',
    'verb',
    'subject',
    'gear',
    'medical',
    'weapon',
    'ammo',
    'crown',
    'rig',
  ];
  const tiles = icons.map((icon) => {
    const pixels = inventoryPixels(icon);
    expect(pixels).toHaveLength(TILE * TILE * 4);
    const colors = new Set(new Uint32Array(pixels.buffer));
    expect(colors.has(0), icon).toBe(true);
    expect(colors.size, icon).toBeGreaterThanOrEqual(5);
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3]) expect(pixels[i], icon).toBeGreaterThan(0);
    }
    return pixels.join();
  });
  expect(new Set(tiles).size).toBe(icons.length);
});
