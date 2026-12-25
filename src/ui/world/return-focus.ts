import { useLayoutEffect, useRef } from 'preact/hooks';

const nameOf = (el: Element | null) => el?.getAttribute('aria-label') ?? el?.textContent ?? '';

/**
 * Where a screen of its own was opened from: call the result as it opens, and once `away` is over
 * the focus goes to the same button on the screen drawn again, found by its name.
 */
export function useReturnFocus(away: boolean): () => void {
  const opener = useRef('');
  useLayoutEffect(() => {
    if (away || !opener.current) return;
    const same = [...document.querySelectorAll('button')].filter(
      (b) => nameOf(b) === opener.current && b.checkVisibility({ visibilityProperty: true }),
    );
    opener.current = '';
    same[0]?.focus();
  }, [away]);
  return () => {
    opener.current = nameOf(document.activeElement);
  };
}
