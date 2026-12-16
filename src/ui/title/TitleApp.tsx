import { lazy, Suspense } from 'preact/compat';
import { slotSummary } from '../../render/save-view.ts';
import { data } from '../builder/data.ts';
import { activeSlot, loadWorldText } from '../storage.ts';
import { launchHash } from '../world/launch.ts';
import { setMode, useMode } from '../mode.ts';
import { StartActions } from './StartActions.tsx';
import './title.css';

const ChromeTitle = lazy(() =>
  import('./ChromeTitle.tsx').then(({ ChromeTitle }) => ({ default: ChromeTitle })),
);

const go = (hash: string) => {
  location.hash = hash;
};

/** The fantasy crawler's title, or Chrome Wastes', as the mode switch above them says. */
export function TitleApp() {
  const mode = useMode();
  return (
    <div class="screen centered">
      <main class="screen-card title-card">
        <div class="actions mode-switch" role="group" aria-label="Game">
          <button
            type="button"
            aria-pressed={mode === 'fantasy'}
            onClick={() => setMode('fantasy')}
          >
            Fantasy
          </button>
          <button type="button" aria-pressed={mode === 'chrome'} onClick={() => setMode('chrome')}>
            Chrome Wastes
          </button>
        </div>
        {mode === 'chrome' ? (
          <Suspense fallback={<p role="status">Loading Chrome Wastes…</p>}>
            <ChromeTitle />
          </Suspense>
        ) : (
          <FantasyTitle />
        )}
        <p class="title-more">
          <a href="#/help">Help</a> · <a href="#/settings">Settings</a> ·{' '}
          <a href="#/about">About</a>
        </p>
      </main>
    </div>
  );
}

/** The first screen: continue the journey, set out with the starter party, or make a character. */
function FantasyTitle() {
  const slot = activeSlot();
  const saved = loadWorldText(slot);
  return (
    <>
      <h1>Wastes Crawler</h1>
      <p class="hint">
        A party-based dungeon crawler on the Worlds Without Number rules, twenty years after the
        Dark Lord vanished.
      </p>
      <StartActions
        resume={
          saved === null
            ? null
            : {
                label: 'Continue journey',
                detail: `Slot ${slot}: ${slotSummary(saved, data)}`,
                href: launchHash('continue'),
              }
        }
        starter={{
          label: 'New journey with the starter party',
          detail: `${data.content.starterParty.length} ready-made characters in the main campaign`,
          slot,
          occupied: saved !== null,
          start: () => go(launchHash('starters')),
        }}
        links={[
          {
            label: 'Overland',
            href: '#/world',
            detail: 'Save slots, realms, custom maps, and save files',
          },
          {
            label: 'Character creation',
            href: '#/builder/new',
            detail: 'Make a character for your party',
          },
          { label: 'Characters', href: '#/builder', detail: 'View and manage your roster' },
          { label: 'Arena', href: '#/arena', detail: 'Set up a practice fight' },
        ]}
      />
    </>
  );
}
