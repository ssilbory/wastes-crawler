import type { Cell } from '../../rules/grid.ts';

/**
 * A click on a level map as the square under it, for walking there, or nothing off the level.
 * `size` is the map's pixels a square, `width` and `height` its squares across and down.
 */
export function pickSquare(
  e: MouseEvent,
  size: number,
  width: number,
  height: number,
  onPick: (cell: Cell) => void,
): void {
  // From the click to the map's own units, however the map is scaled or letterboxed to fit its
  // box (a phone caps its height; mobile.css).
  const svg = e.currentTarget as SVGSVGElement;
  const ctm = svg.getScreenCTM();
  if (!ctm) return;
  const at = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
  const x = Math.floor(at.x / size);
  const y = Math.floor(at.y / size);
  if (x >= 0 && y >= 0 && x < width && y < height) onPick({ x, y });
}
