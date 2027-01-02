import { useEffect, useRef } from 'preact/hooks';

/** Controls Space and Enter already press when focused. */
export const CONTROLS =
  'button, a, summary, [role="button"], [role="tab"], [role="radio"], [role="checkbox"]';

const SCROLLS = /^( |Arrow(Up|Down|Left|Right)|Page(Up|Down)|Home|End)$/;
/** The box of a log that scrolls and takes the focus, not the buttons and filters above it. */
const LOG = '[data-scrolls="log"][tabindex], [data-scrolls="log"] [tabindex]';

/**
 * Whether a key press is the page's to take as a shortcut: not typed into a text field or select,
 * not a Ctrl, Cmd, or Alt chord, not already handled, and not while a modal dialog owns the
 * keyboard. Space and Enter on a focused button, link, or tab press it, as
 * the browser does.
 */
export function isShortcut(e: KeyboardEvent): boolean {
  if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return false;
  const target = e.target as HTMLElement | null;
  if (target?.closest('input, select, textarea, [contenteditable]')) return false;
  if (document.querySelector('[aria-modal="true"]')) return false;
  if (SCROLLS.test(e.key) && target?.closest(LOG)) return false;
  return !((e.key === ' ' || e.key === 'Enter') && target?.closest(CONTROLS));
}

/**
 * Single-key shortcuts for a screen while it is mounted, keyed by `KeyboardEvent.key` (letters in
 * lower case). A key with no action, or undefined, does nothing. Keys typed into a text field or a
 * select, chords with Ctrl, Cmd, or Alt, and any key while a modal dialog is open (it owns the
 * keyboard) are left alone, as is every key while `active` says no.
 */
export function useKeys(
  keys: Record<string, (() => void) | undefined>,
  active: () => boolean = () => true,
): void {
  const current = useRef({ keys, active });
  current.current = { keys, active };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A held key acts once: holding Q plays one quarter, not a day.
      if (e.repeat || !isShortcut(e) || !current.current.active()) return;
      const run = current.current.keys[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!run) return;
      e.preventDefault();
      run();
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
}
