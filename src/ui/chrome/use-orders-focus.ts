import { useLayoutEffect, useRef } from 'preact/hooks';

/** Keeps focus in the orders when the one it was on goes, as the next operator's take their place. */
export function useOrdersFocus() {
  const screen = useRef<HTMLElement>(null);
  const orders = () => screen.current?.querySelector<HTMLElement>('.battle-orders');
  // Read before this render takes the button in focus away.
  const within = orders()?.contains(document.activeElement) ?? false;
  useLayoutEffect(() => {
    const at = document.activeElement;
    if (within && (!at || at === document.body || at.matches(':disabled')))
      orders()?.focus({ preventScroll: true });
  });
  return screen;
}
