import { loadOperators } from '../chrome/storage.ts';

const go = (hash: string) => {
  location.hash = hash;
};

/** Chrome Wastes' title: overland saves, character creation, operators, and practice fights. */
export function ChromeTitle() {
  const crew = loadOperators().operators.length;
  return (
    <>
      <h1>Chrome Wastes</h1>
      <p class="hint">
        Cars, drones, and chrome in the wasteland outside the city, on the Cities Without Number
        rules.
      </p>
      <nav class="title-actions" aria-label="Start">
        <button type="button" class="create" onClick={() => go('#/chrome/wastes')}>
          Overland
          <span class="title-sub">Start or continue a campaign in one of three save slots</span>
        </button>
        <button type="button" onClick={() => go('#/chrome/new')}>
          Character creation
          <span class="title-sub">Make an operator for your crew</span>
        </button>
        <button type="button" onClick={() => go('#/chrome')}>
          Operators
          <span class="title-sub">View and delete the characters for your crews</span>
        </button>
        <button type="button" onClick={() => go('#/chrome/skirmish')} disabled={crew === 0}>
          Skirmish
          <span class="title-sub">A practice fight; nothing is saved</span>
        </button>
      </nav>
    </>
  );
}
