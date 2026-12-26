import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { fullscreenAvailable, toggleFullscreen, useFullscreen } from './fullscreen.ts';
import { useScreenMenu } from './screen-menu.ts';
import { useMode } from './mode.ts';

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

/**
 * A ☰ button in the corner; the modes open in a popup instead of a bar across every page. A screen
 * with a menu of its own (the overland map's windows, screen-menu.ts) shows that in their place.
 */
export function AppMenu(props: { route: Route }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const fullscreen = useFullscreen();
  const screen = useScreenMenu();
  const entries = useMode() === 'chrome' ? CHROME : FANTASY;
  const current = currentOf(entries, location.hash, props.route);
  // Before paint, so Escape works the moment the menu shows.
  useLayoutEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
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
        <nav id="app-menu-list" class="app-menu-list" aria-label={screen ? 'Windows' : 'Sections'}>
          {screen
            ? screen.items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  class={item.rule ? 'app-menu-pick ruled' : 'app-menu-pick'}
                  onClick={() => {
                    setOpen(false);
                    root.current?.querySelector('button')?.focus();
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
      )}
    </div>
  );
}
