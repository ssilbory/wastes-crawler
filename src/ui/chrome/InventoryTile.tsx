import { useLayoutEffect, useRef } from 'preact/hooks';
import { memoryStick } from '../../data/memory-stick.ts';
import type { OperatorItem } from '../../data/schemas/cwn/index.ts';
import { BULLETS, MEDKITS } from '../../game/cwn/combat/setup.ts';
import { VR_CROWN } from '../../game/cwn/hacking.ts';
import { inventoryPixels, TILE, type InventoryIcon } from '../../render/pixel/inventory.ts';

export function itemIcon({ kind, id }: OperatorItem): InventoryIcon {
  if (kind !== 'gear') return kind;
  if (id === memoryStick.id) return 'stick';
  if (id === VR_CROWN) return 'crown';
  if (id === BULLETS) return 'ammo';
  if (MEDKITS.includes(id)) return 'medical';
  return 'gear';
}

export function InventoryTile({ icon }: { icon: InventoryIcon }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    canvas.current
      ?.getContext('2d')
      ?.putImageData(new ImageData(inventoryPixels(icon), TILE, TILE), 0, 0);
  }, [icon]);
  return (
    <canvas class="inventory-tile" width={TILE} height={TILE} ref={canvas} aria-hidden="true" />
  );
}
