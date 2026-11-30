import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { ConfirmButton } from '../confirm.tsx';
import { wastes } from '../chrome/data.ts';
import { loadOperators } from '../chrome/storage.ts';
import { loadWastesWorld, saveWastesWorld } from '../chrome/storage-world.ts';

const go = (hash: string) => {
  location.hash = hash;
};

/** Where a saved Chrome Wastes game stands: the map, the day, and the crew. */
function summary(w: WastesWorld): string {
  const map = wastes.maps.find((m) => m.id === w.map)?.name ?? w.map;
  if (w.over) return `${map}, day ${w.day}: the crew is lost`;
  return `${map}, day ${w.day}: ${w.crew.map((o) => o.name).join(', ')}`;
}

/** Chrome Wastes' title: carry on, start over, the operators, or a practice fight. */
export function ChromeTitle() {
  const saved = loadWastesWorld();
  const crew = loadOperators().operators.length;
  return (
    <>
      <h1>Chrome Wastes</h1>
      <p class="hint">
        Cars, drones, and chrome in the wasteland outside the city, on the Cities Without Number
        rules.
      </p>
      <nav class="title-actions" aria-label="Start">
        {saved !== null && (
          <button type="button" class="create" onClick={() => go('#/chrome/wastes')}>
            Continue
            <span class="title-sub">{summary(saved)}</span>
          </button>
        )}
        <ConfirmButton
          class={saved === null ? 'create' : undefined}
          ask={saved !== null}
          confirm="Abandon the current game"
          onConfirm={() => {
            saveWastesWorld(null);
            go(crew > 0 ? '#/chrome/wastes' : '#/chrome/new');
          }}
        >
          New game
          <span class="title-sub">
            {crew > 0
              ? `Pick a crew from your ${crew} operator${crew === 1 ? '' : 's'} and roll out`
              : 'Make your first operator, then roll out'}
          </span>
        </ConfirmButton>
        <button type="button" onClick={() => go('#/chrome')}>
          Operators
          <span class="title-sub">Make, view, and delete the characters for your crews</span>
        </button>
        <button type="button" onClick={() => go('#/chrome/skirmish')} disabled={crew === 0}>
          Skirmish
          <span class="title-sub">A practice fight; nothing is saved</span>
        </button>
      </nav>
    </>
  );
}
