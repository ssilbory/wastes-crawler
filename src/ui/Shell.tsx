import { lazy, Suspense } from 'preact/compat';
import { useEffect, useState } from 'preact/hooks';
import { AboutApp } from './about/AboutApp.tsx';
import { AppMenu, type Route } from './AppMenu.tsx';
import { HelpApp } from './help/HelpApp.tsx';
import { HintSheet } from './hint.tsx';
import { ArenaApp } from './arena/ArenaApp.tsx';
import { CharactersApp } from './builder/CharactersApp.tsx';
import { EditorApp } from './editor/EditorApp.tsx';
import { MapEditorApp } from './map-editor/MapEditorApp.tsx';
import { SettingsApp } from './settings/SettingsApp.tsx';
import { TitleApp } from './title/TitleApp.tsx';
import { WorldApp } from './world/WorldApp.tsx';
import { setMode } from './mode.ts';

const ChromeApp = lazy(() =>
  import('./chrome/ChromeApp.tsx').then(({ ChromeApp }) => ({ default: ChromeApp })),
);

/** Screens that belong to one game switch the menu to it; the shared ones leave it be. */
const FANTASY_ONLY: readonly Route[] = ['builder', 'arena', 'world', 'editor', 'maps'];
function followRoute(route: Route): void {
  if (route === 'chrome') setMode('chrome');
  else if (FANTASY_ONLY.includes(route)) setMode('fantasy');
}

const routeOf = (hash: string): Route =>
  hash.startsWith('#/chrome')
    ? 'chrome'
    : hash.startsWith('#/builder')
      ? 'builder'
      : hash.startsWith('#/arena')
        ? 'arena'
        : hash.startsWith('#/world')
          ? 'world'
          : hash.startsWith('#/settings')
            ? 'settings'
            : hash.startsWith('#/editor')
              ? 'editor'
              : hash.startsWith('#/maps')
                ? 'maps'
                : hash.startsWith('#/help')
                  ? 'help'
                  : hash.startsWith('#/about')
                    ? 'about'
                    : 'title';

export function Shell() {
  const [route, setRoute] = useState<Route>(() => {
    const r = routeOf(location.hash);
    followRoute(r);
    return r;
  });
  useEffect(() => {
    const onHash = () => {
      const r = routeOf(location.hash);
      followRoute(r);
      setRoute(r);
    };
    addEventListener('hashchange', onHash);
    return () => removeEventListener('hashchange', onHash);
  }, []);
  return (
    <>
      <AppMenu route={route} />
      <HintSheet />
      {route === 'arena' ? (
        <ArenaApp />
      ) : route === 'world' ? (
        <WorldApp />
      ) : route === 'settings' ? (
        <SettingsApp />
      ) : route === 'editor' ? (
        <EditorApp />
      ) : route === 'maps' ? (
        <MapEditorApp />
      ) : route === 'help' ? (
        <HelpApp />
      ) : route === 'about' ? (
        <AboutApp />
      ) : route === 'builder' ? (
        <CharactersApp />
      ) : route === 'chrome' ? (
        <Suspense fallback={<p role="status">Loading Chrome Wastes…</p>}>
          <ChromeApp />
        </Suspense>
      ) : (
        <TitleApp />
      )}
    </>
  );
}
