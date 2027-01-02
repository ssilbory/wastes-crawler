import type { JSHandle, Page } from '@playwright/test';

/**
 * The open layer drawn over the rest: a sheet or window, the open ☰ menu, a description, or the
 * opened notices; the document if none is. It runs in the page, so it stands on its own.
 */
function topmost(): Element | Document {
  const layers = [
    '.app-menu:has(.app-menu-list)',
    '.sheet-dialog-backdrop',
    '.map-window',
    '.pop-out:has(.fantasy-map)',
    '.hint-sheet-backdrop',
    '.toasts:has(.toast-all)',
  ].join(', ');
  /** The z-index of each stacking context it is in, outermost first. */
  const stack = (el: Element) => {
    const path: number[] = [];
    for (let up: Element | null = el; up; up = up.parentElement) {
      const { display, position, zIndex, contain } = getComputedStyle(up);
      if (display === 'contents') continue;
      const placed = position !== 'static' && zIndex !== 'auto';
      if (placed || position === 'fixed' || /layout|paint|content|strict/.test(contain))
        path.unshift(placed ? Number(zIndex) : 0);
    }
    return path;
  };
  const over = (a: number[], b: number[]) => {
    for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
      const by = (a[i] ?? 0) - (b[i] ?? 0);
      if (by !== 0) return by > 0;
    }
    // Level, the later one in the document is drawn over the other.
    return true;
  };
  let top: Element | null = null;
  for (const el of document.querySelectorAll(layers))
    if (el.checkVisibility() && (!top || over(stack(el), stack(top)))) top = el;
  return top ?? document;
}

export const topLayer = (page: Page): Promise<JSHandle<Element | Document>> =>
  page.evaluateHandle(topmost);
