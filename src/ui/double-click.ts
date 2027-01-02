import { useRef } from 'preact/hooks';

/**
 * What a click is on: the row it is about (`data-row`, or a list's picked one), and the button's
 * own words, less the sums that change in place.
 */
function pressed(panel: HTMLElement, target: EventTarget | null): string {
  const on = (target as Element).closest('button, [role="option"]');
  const list = on?.closest('.list-detail') ?? panel;
  const about = on?.closest<HTMLElement>('[data-row]') ?? list.querySelector('[data-row]');
  const words = on?.getAttribute('aria-label') ?? on?.textContent;
  return `${about?.getAttribute('data-row')}: ${words?.replace(/\d+/g, '')}`;
}

/** An `onClickCapture` under which a double click never presses what its first click put there. */
export function useDoubleClickGuard() {
  const first = useRef('');
  return (e: MouseEvent & { currentTarget: HTMLElement }) => {
    const now = pressed(e.currentTarget, e.target);
    // The second click of a double click has a detail of 2.
    if (e.detail > 1 && now !== first.current) e.stopPropagation();
    else first.current = now;
  };
}
