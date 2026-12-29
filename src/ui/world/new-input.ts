const KINDS = ['pointerdown', 'keydown', 'wheel', 'click'] as const;

/** Hears every new input before the page acts on it, until the returned call stops it. */
export function onNewInput(heard: (e: Event) => void): () => void {
  const listen = (e: Event) => {
    // A key still held is no new input.
    if (!(e instanceof KeyboardEvent && e.repeat)) heard(e);
  };
  const options = { capture: true, passive: true };
  for (const kind of KINDS) addEventListener(kind, listen, options);
  return () => {
    for (const kind of KINDS) removeEventListener(kind, listen, options);
  };
}

const OPENER = '[aria-haspopup]';
const MAP = `.zoom-scroll, .zoom-controls, .zoom-controls ${OPENER}`;

/** Whether an input pans or zooms the map, or picks a hex on it. */
export function movesMap(e: Event): boolean {
  const part = e.target instanceof Element ? e.target.closest(MAP) : null;
  if (!part || part.matches(OPENER)) return false;
  return !(e instanceof KeyboardEvent) || /^(Arrow|Page|Home|End|Enter| $)/.test(e.key);
}
