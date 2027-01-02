// Zoom for the overland map (Sam's ask): the steps it moves through, and where to scroll so the
// point being looked at stays put as the map grows or shrinks. Pure; src/ui/world/ZoomFrame.tsx
// applies it.

/** Zoom levels, as multiples of the map fitted to its frame. 1 is the whole map. */
export const ZOOMS = [1, 1.2, 1.5, 2, 3, 4] as const;

/** The standard levels, and a midpoint between each pair from 1.5 up. */
export const FINE_ZOOMS = [1, 1.2, 1.5, 1.75, 2, 2.5, 3, 3.5, 4] as const;

/** Display space after stretching along world axes and then orienting the map. */
export function mapDisplay(size: { width: number; height: number }, wide = false, westUp = false) {
  const sx = wide ? 1.2 : 1;
  const sy = wide ? 0.85 : 1;
  const width = size.width * sx;
  const height = size.height * sy;
  const turn = westUp ? `translate(${height} 0) rotate(90)` : '';
  const stretch = wide ? `scale(${sx} ${sy})` : '';
  return {
    width: westUp ? height : width,
    height: westUp ? width : height,
    horizontalScale: westUp ? sy : sx,
    westUp,
    transform: [turn, stretch].filter(Boolean).join(' ') || undefined,
  };
}

export type MapDisplay = ReturnType<typeof mapDisplay>;

/** Whether a landscape phone turns the chart west-up: only one taller than it is wide, as shown. */
export function turnsWestUp(
  size: { width: number; height: number },
  wide: boolean,
  landscape: boolean,
): boolean {
  if (!landscape) return false;
  const shown = mapDisplay(size, wide);
  return shown.height > shown.width;
}

/** The next zoom in (+1) or out (-1), held at the ends. */
export function stepZoom(zoom: number, dir: 1 | -1, levels: readonly number[] = ZOOMS): number {
  const at = levels.findIndex((z) => z >= zoom);
  const i = at < 0 ? levels.length - 1 : at;
  const next = dir > 0 ? (levels[i] === zoom ? i + 1 : i) : i - 1;
  return levels[Math.min(levels.length - 1, Math.max(0, next))] as number;
}

/** A scroll box: how far it is scrolled, how much of it shows, and how big its content is. */
export interface ScrollBox {
  left: number;
  top: number;
  width: number;
  height: number;
  scrollWidth: number;
  scrollHeight: number;
}

/**
 * Where to scroll after zooming so that `focus` (a fraction of the content, 0 to 1 each way)
 * sits where it did in the view: at the same place in the frame, or in its middle when `centre`.
 */
export function refocus(
  before: ScrollBox,
  after: Pick<ScrollBox, 'width' | 'height' | 'scrollWidth' | 'scrollHeight'>,
  focus: { x: number; y: number },
  centre = false,
): { left: number; top: number } {
  // Where the focus sat in the frame, as a fraction of the frame.
  const fx = centre ? 0.5 : (focus.x * before.scrollWidth - before.left) / before.width;
  const fy = centre ? 0.5 : (focus.y * before.scrollHeight - before.top) / before.height;
  const clamp = (v: number, max: number) => Math.round(Math.min(Math.max(0, v), Math.max(0, max)));
  return {
    left: clamp(focus.x * after.scrollWidth - fx * after.width, after.scrollWidth - after.width),
    top: clamp(focus.y * after.scrollHeight - fy * after.height, after.scrollHeight - after.height),
  };
}

/** Whether a map is still scrolled to `place`, or as near as its edges allow since it was resized. */
export const stillAt = (place: { left: number; top: number }, box: ScrollBox): boolean =>
  Math.abs(Math.min(place.left, box.scrollWidth - box.width) - box.left) <= 1 &&
  Math.abs(Math.min(place.top, box.scrollHeight - box.height) - box.top) <= 1;

/** The middle of what the frame shows, as a fraction of the content. */
export const viewCentre = (box: ScrollBox) => ({
  x: (box.left + box.width / 2) / box.scrollWidth,
  y: (box.top + box.height / 2) / box.scrollHeight,
});

/** A box on the map, as fractions of its width and height, 0 to 1 each way. */
export interface MapBounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Where to scroll to bring a mark into view, with `centre` in the middle of the frame as far as the
 * map's edges allow; null when all of the mark shows already, or no scroll would help. `covers` are
 * what lies over the frame, such as its buttons, in pixels from its corner.
 */
export function revealScroll(
  box: ScrollBox,
  mark: MapBounds,
  centre: { x: number; y: number },
  covers: readonly MapBounds[] = [],
): { left: number; top: number } | null {
  // Scrolls round to whole pixels, so half of one doesn't count as cut off.
  const within = (a: number, b: number, from: number, length: number) =>
    a >= from - 0.5 && b <= from + length + 0.5;
  const [x0, x1] = [mark.x0 * box.scrollWidth, mark.x1 * box.scrollWidth];
  const [y0, y1] = [mark.y0 * box.scrollHeight, mark.y1 * box.scrollHeight];
  const shown = within(x0, x1, box.left, box.width) && within(y0, y1, box.top, box.height);
  const covered = covers.some(
    (c) =>
      x1 - box.left > c.x0 && x0 - box.left < c.x1 && y1 - box.top > c.y0 && y0 - box.top < c.y1,
  );
  if (shown && !covered) return null;
  const to = refocus(box, box, centre, true);
  return to.left === box.left && to.top === box.top ? null : to;
}

/**
 * The box about the hexes the party knows, `margin` pixels wider each way, as fractions of the
 * map; null when everything is known, since Fit already shows it all.
 */
export function knownBounds(
  cells: readonly { cx: number; cy: number; terrain: string | null; work?: string | null }[],
  map: { width: number; height: number },
  margin: number,
): MapBounds | null {
  const known = cells.filter((c) => c.terrain !== null || c.work);
  if (known.length === 0 || known.length === cells.length) return null;
  const xs = known.map((c) => c.cx);
  const ys = known.map((c) => c.cy);
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  return {
    x0: clamp((Math.min(...xs) - margin) / map.width),
    y0: clamp((Math.min(...ys) - margin) / map.height),
    x1: clamp((Math.max(...xs) + margin) / map.width),
    y1: clamp((Math.max(...ys) + margin) / map.height),
  };
}

/**
 * The closest zoom that still shows all of `bounds` in a frame of `frame` pixels. Zoomed in, the
 * map fills the frame's width `zoom` times over and keeps its shape, so a box shows when it is no
 * wider than 1/zoom of the map and its height, so scaled, fits the frame's.
 */
export function fitZoom(
  bounds: MapBounds,
  frame: { width: number; height: number },
  map: { width: number; height: number },
  levels: readonly number[] = ZOOMS,
): number {
  const tall = (frame.width * map.height) / map.width;
  const fits = (z: number) =>
    (bounds.x1 - bounds.x0) * z <= 1 && (bounds.y1 - bounds.y0) * z * tall <= frame.height;
  return [...levels].reverse().find(fits) ?? 1;
}

/** How far, in pixels, a press must move before it drags the map rather than clicks a hex. */
export const PAN_SLOP = 5;

/**
 * Where to scroll while dragging a zoomed map (Sam's ask): the content follows the pointer, so
 * the scroll moves against it. Null while the press is still within `PAN_SLOP` of where it began,
 * so a slightly shaky click still picks its hex.
 */
export function dragScroll(
  start: { x: number; y: number; left: number; top: number },
  at: { x: number; y: number },
  panning: boolean,
): { left: number; top: number } | null {
  const dx = at.x - start.x;
  const dy = at.y - start.y;
  if (!panning && Math.hypot(dx, dy) < PAN_SLOP) return null;
  return { left: start.left - dx, top: start.top - dy };
}
