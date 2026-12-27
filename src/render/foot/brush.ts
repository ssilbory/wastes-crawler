// The brush and the few things every backdrop of a Chrome fight on foot shares (backdrop.ts).
import type { Column } from './foot-scene.ts';

/** Fills a rectangle of art pixels. */
export type Brush = (color: string, x: number, y: number, w: number, h: number) => void;

export interface Ground {
  w: number;
  h: number;
  /** Where the back wall or the shops meet the floor. */
  horizon: number;
  columns: readonly Pick<Column, 'label' | 'x0' | 'x1'>[];
}

/** A number from 0 to 1 that is always the same for the same place. */
export const chance = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};

/** A sky from its darkest at the top to its brightest at the horizon. */
export function sky(
  brush: Brush,
  { w, horizon }: Pick<Ground, 'w' | 'horizon'>,
  colors: readonly string[],
): void {
  const deep = Math.round(horizon * 0.9);
  for (let y = 0; y < deep; y++) {
    const v = (y / deep) * (colors.length - 1);
    for (let x = 0; x < w; x++) {
      const dither = ((x & 1) * 2 + ((x ^ y) & 1)) / 4 + 0.12;
      const at = Math.floor(v + (v % 1 > 0.55 ? dither : dither * 0.4));
      brush(colors[Math.min(colors.length - 1, at)] as string, x, y, 1, 1);
    }
  }
}
