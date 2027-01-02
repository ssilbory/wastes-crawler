// How the ☰ menu (src/ui/AppMenu.tsx) lays its items out. Pure.

/** The space a menu can take, and the least width that holds a column of it, in pixels. */
export interface MenuRoom {
  width: number;
  height: number;
  column: number;
}

/** One column while the items fit it, or two where they don't and there is width for both. */
export function menuColumns(heights: readonly number[], room: MenuRoom): 1 | 2 {
  const total = heights.reduce((sum, h) => sum + h, 0);
  return total > room.height && room.width >= room.column * 2 ? 2 : 1;
}
