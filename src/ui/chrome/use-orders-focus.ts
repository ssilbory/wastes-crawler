import { useLayoutEffect, useRef } from 'preact/hooks';

/**
 * Keeps focus in the orders when the one it was on goes, as the next operator's take their place.
 * With `whole`, when anything on the screen that had focus goes, such as End turn.
 */
export function useOrdersFocus({ whole = false } = {}) {
  const screen = useRef<HTMLElement>(null);
  const orders = () => screen.current?.querySelector<HTMLElement>('.battle-orders');
  // Read before this render takes the button in focus away.
  const within = (whole ? screen.current : orders())?.contains(document.activeElement) ?? false;
  const keep = () => {
    const at = document.activeElement;
    if (!at || at === document.body || at.matches(':disabled'))
      orders()?.focus({ preventScroll: true });
  };
  useLayoutEffect(() => {
    if (!within) return;
    if (!whole) return keep();
    // A window that is closing gives focus back first (dialog.ts), and an open one keeps it.
    queueMicrotask(() => document.querySelector('[role="dialog"]') || keep());
  });
  return screen;
}
