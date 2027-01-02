import type { RefObject } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { menuColumns } from '../render/menu-view.ts';
import { fullscreenAvailable, toggleFullscreen, useFullscreen } from './fullscreen.ts';
import { useScreenMenu } from './screen-menu.ts';
import { useMode } from './mode.ts';
import { Pages } from './Pages.tsx';

export type Route =
  | 'title'
  | 'builder'
  | 'chrome'
  | 'arena'
  | 'world'
  | 'editor'
  | 'maps'
  | 'settings'
  | 'help'
  | 'about';

/** The least width of a column of items (app-menu.css). */
const COLUMN_REM = 12;

type Entry = { href: string; label: string };

/** The fantasy crawler's sections. */
const FANTASY: Entry[] = [
  { href: '#/title', label: 'Title screen' },
  { href: '#/world', label: 'Overland' },
  { href: '#/builder', label: 'Characters' },
  { href: '#/arena', label: 'Arena' },
  { href: '#/editor', label: 'Level editor' },
  { href: '#/maps', label: 'Map editor' },
  { href: '#/settings', label: 'Settings' },
  { href: '#/help', label: 'Help' },
  { href: '#/about', label: 'About' },
];

/** Chrome Wastes' sections. */
const CHROME: Entry[] = [
  { href: '#/title', label: 'Title screen' },
  { href: '#/chrome/wastes', label: 'Overland' },
  { href: '#/chrome', label: 'Operators' },
  { href: '#/chrome/new', label: 'Character creation' },
  { href: '#/chrome/skirmish', label: 'Skirmish' },
  { href: '#/settings', label: 'Settings' },
  { href: '#/help', label: 'Help' },
  { href: '#/about', label: 'About' },
];

/** The entry for the page shown now: the longest href the address starts with. */
function currentOf(entries: readonly Entry[], hash: string, route: Route): string | undefined {
  if (route === 'title') return '#/title';
  return entries
    .filter((e) => hash === e.href || hash.startsWith(`${e.href}/`))
    .sort((a, b) => b.href.length - a.href.length)[0]?.href;
}

/** How many columns the open menu's items take, from their own heights and the room the CSS gives. */
function useMenuColumns(card: RefObject<HTMLDivElement>, list: RefObject<HTMLElement>): number {
  const [columns, setColumns] = useState(1);
  const measure = () => {
    if (!card.current || !list.current) return;
    const px = (el: Element, of: string) =>
      parseFloat(getComputedStyle(el).getPropertyValue(of)) || 0;
    const edges = 2 * (px(card.current, 'padding-top') + px(card.current, 'border-top-width'));
    const heights = [...list.current.children].map(
      (el) => (el as HTMLElement).offsetHeight + px(el, 'margin-top'),
    );
    const room = {
      height: px(card.current, 'max-height') - edges,
      width: px(card.current, 'max-width') - edges,
      column: COLUMN_REM * px(document.documentElement, 'font-size'),
    };
    setColumns(menuColumns(heights, room));
  };
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    addEventListener('resize', measure);
    return () => removeEventListener('resize', measure);
  }, []);
  return columns;
}

/**
 * A ☰ button in the corner; the modes open in a popup instead of a bar across every page. A screen
 * with a menu of its own (the overland map's windows, screen-menu.ts) shows that in their place. A
 * list longer than the window takes a second column if there is room, and then pages.
 */
export function AppMenu(props: { route: Route }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLElement>(null);
  const columns = useMenuColumns(card, list);
  const fullscreen = useFullscreen();
  const screen = useScreenMenu();
  const entries = useMode() === 'chrome' ? CHROME : FANTASY;
  const current = currentOf(entries, location.hash, props.route);
  // Before paint, so Escape works the moment the menu shows.
  useLayoutEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // Safari leaves the focus on the page when a button is clicked.
      const at = document.activeElement;
      if (at === document.body || card.current?.contains(at)) button.current?.focus();
      setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    addEventListener('keydown', onKey);
    addEventListener('click', onClick);
    return () => {
      removeEventListener('keydown', onKey);
      removeEventListener('click', onClick);
    };
  }, [open]);
  return (
    <div class="app-menu" ref={root}>
      <button
        ref={button}
        type="button"
        class="app-menu-button"
        aria-label="Menu"
        aria-expanded={open}
        aria-controls="app-menu-list"
        onClick={() => setOpen(!open)}
      >
        <span aria-hidden="true">☰</span>
      </button>
      {open && (
        <div ref={card} class="app-menu-list" style={{ '--page-columns': columns }}>
          <Pages label="The menu">
            <nav ref={list} id="app-menu-list" aria-label={screen ? 'Windows' : 'Sections'}>
              {screen
                ? screen.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      class={item.rule ? 'app-menu-pick ruled' : 'app-menu-pick'}
                      onClick={() => {
                        setOpen(false);
                        button.current?.focus();
                        screen.onPick(item.id);
                      }}
                    >
                      {item.label}
                    </button>
                  ))
                : entries.map((r) => (
                    <a
                      key={r.href}
                      href={r.href}
                      aria-current={current === r.href ? 'page' : undefined}
                      onClick={() => setOpen(false)}
                    >
                      {r.label}
                    </a>
                  ))}
              {fullscreenAvailable() && (
                <button
                  type="button"
                  class="app-menu-item"
                  onClick={() => {
                    setOpen(false);
                    void toggleFullscreen();
                  }}
                >
                  {fullscreen ? 'Leave full screen' : 'Full screen'}
                </button>
              )}
            </nav>
          </Pages>
        </div>
      )}
    </div>
  );
}
