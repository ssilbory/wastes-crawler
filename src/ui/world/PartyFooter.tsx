import { useLayoutEffect, useRef } from 'preact/hooks';
import type { Member } from '../../game/world/types.ts';
import { PHONE, PHONE_LANDSCAPE } from '../media.ts';
import { PartyPanel } from './PartyPanel.tsx';

/** The least height the dungeon view keeps before the party gives way to it, in pixels. */
const LEAST_VIEW = 80;
/** The most of the window the party takes beside an encounter's choices. */
const MOST_BY_ENCOUNTER = 0.24;

/** Whether the party's full cards leave the rest of the screen too little room. */
function crowded(footer: HTMLElement, screen: HTMLElement): boolean {
  if (!matchMedia(`${PHONE}, ${PHONE_LANDSCAPE}`).matches) return false;
  if (screen.querySelector('.encounter'))
    return footer.offsetHeight > innerHeight * MOST_BY_ENCOUNTER;
  const view = screen.querySelector<HTMLElement>('.dungeon-main');
  return (
    screen.scrollHeight > screen.clientHeight + 1 || (!!view && view.offsetHeight < LEAST_VIEW)
  );
}

/**
 * The party along the foot of the map and the dungeon: full cards, or one row of faces where they
 * don't fit (party-faces.css). Tried with the full cards each time, before anything is drawn.
 */
export function PartyFooter(props: { members: Member[]; onMember: (id: string) => void }) {
  const box = useRef<HTMLElement>(null);
  const fit = useRef(() => {
    const footer = box.current;
    const screen = footer?.closest<HTMLElement>('.world');
    if (!footer || !screen) return;
    footer.classList.remove('faces');
    footer.classList.toggle('faces', crowded(footer, screen));
  });
  useLayoutEffect(() => fit.current());
  useLayoutEffect(() => {
    const screen = box.current?.closest('.world');
    if (!screen) return;
    // The screen turns or its text grows, or what shares it with the party changes.
    const sizes = new ResizeObserver(() => fit.current());
    for (const el of screen.querySelectorAll(
      '.exploration-readouts, .exploration-actions, .dungeon-side',
    ))
      sizes.observe(el);
    sizes.observe(screen);
    return () => sizes.disconnect();
  }, []);
  return (
    <footer ref={box} class="exploration-party">
      <PartyPanel members={props.members} strip onMember={props.onMember} />
    </footer>
  );
}
