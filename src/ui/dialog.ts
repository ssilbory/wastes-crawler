import type { RefObject } from 'preact';
import { useLayoutEffect } from 'preact/hooks';

const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/** Open dialogs, oldest first: only the newest answers Escape and Tab. */
const stack: object[] = [];

/**
 * Focus for a dialog while it is mounted: it moves to `focus` (or the box) on opening and goes
 * back to `returnTo` (or whatever had it) on closing. With `onEscape`, Escape closes it; with
 * `trap`, Tab and Shift+Tab cycle inside it. A dialog opened over another (an ⓘ description over a
 * character sheet) takes the keys until it closes.
 */
export function useDialog(opts: {
  box: RefObject<HTMLElement>;
  focus?: RefObject<HTMLElement> | undefined;
  returnTo?: HTMLElement | null | undefined;
  onEscape?: (() => void) | undefined;
  trap?: boolean;
  /** The opener was in view: Safari's own scroll to the focus would turn to another page. */
  openerInView?: boolean;
}): void {
  const { box, focus, returnTo, onEscape, trap = false, openerInView = false } = opts;
  // Before paint, so Escape works the moment the dialog shows.
  useLayoutEffect(() => {
    const self = {};
    stack.push(self);
    const opener = returnTo ?? (document.activeElement as HTMLElement | null);
    const giveBack = () => {
      const paged = openerInView && opener !== null && turnTo(opener);
      opener?.focus({ preventScroll: paged });
    };
    (focus?.current ?? box.current)?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (stack.at(-1) !== self) return;
      if (e.key === 'Escape' && onEscape) onEscape();
      if (e.key === 'Tab' && trap) trapTab(e, box.current);
    };
    addEventListener('keydown', onKey);
    return () => {
      removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(self), 1);
      giveBack();
      // The page behind stops being inert later in this same commit, and only then takes the focus.
      queueMicrotask(() => {
        if (document.activeElement === document.body) giveBack();
      });
    };
  }, [box, focus, returnTo, onEscape, trap, openerInView]);
}

/**
 * Turns the pages (Pages.tsx) an element is in to its own, if they were cut anew since it showed;
 * false if it is in none. By its place, since Safari's own scrolling can miss it.
 */
export function turnTo(el: HTMLElement): boolean {
  const pages = el.closest('[data-scrolls="pages"]');
  if (!pages) return false;
  const at = el.getBoundingClientRect();
  const box = pages.getBoundingClientRect();
  if (at.right > box.right) pages.scrollLeft += at.right - box.right;
  else if (at.left < box.left) pages.scrollLeft += at.left - box.left;
  return true;
}

/** Not all can take focus: the ⓘ buttons are hidden with a mouse, and the page buttons with one page. */
const isTabStop = (el: HTMLElement) =>
  el.tabIndex >= 0 &&
  el.getClientRects().length > 0 &&
  getComputedStyle(el).visibility === 'visible' &&
  !el.matches(':disabled') &&
  !el.closest('[inert]');

/** Keeps Tab and Shift+Tab cycling inside the dialog, away from the page it covers. */
function trapTab(e: KeyboardEvent, box: HTMLElement | null): void {
  if (!box) return;
  const items = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(isTabStop);
  const first = items[0];
  const last = items.at(-1);
  if (!first || !last) return;
  // The box itself (a card that took focus on opening) counts as outside: Shift+Tab from it
  // would otherwise leave.
  const active = document.activeElement;
  const inside = active !== box && box.contains(active);
  if (e.shiftKey && (!inside || document.activeElement === first)) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && (!inside || document.activeElement === last)) {
    e.preventDefault();
    first.focus();
  }
}
