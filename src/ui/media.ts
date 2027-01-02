import { useEffect, useState } from 'preact/hooks';

/** The phone layout's width (src/ui/theme/mobile.css). */
export const PHONE = '(max-width: 760px)';
export const PHONE_LANDSCAPE = '(orientation: landscape) and (max-height: 600px)';
/** A phone either way up. */
export const PHONE_ANY = `${PHONE}, (max-height: 500px)`;
/** Where a town's bar is slim: a phone's width, or a wider touch screen on its side. */
export const SLIM_TOWN = `${PHONE}, ${PHONE_LANDSCAPE} and (pointer: coarse)`;

/** Too small for a town's picture, news and party in its bar: they get a tab of their own. */
export const SMALL_TOWN = `${PHONE}, (max-height: 600px)`;

/** Whether a media query matches now, kept up to date as the window changes. */
export function useMedia(query: string): boolean {
  const [on, setOn] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const list = matchMedia(query);
    const change = () => setOn(list.matches);
    change();
    list.addEventListener('change', change);
    return () => list.removeEventListener('change', change);
  }, [query]);
  return on;
}
