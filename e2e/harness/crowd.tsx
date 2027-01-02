import '../../src/main.ts';
import { render } from 'preact';
import { FightScreen } from '../../src/ui/arena/FightScreen.tsx';
import { SpectatorScreen } from '../../src/ui/arena/SpectatorScreen.tsx';
import { crowd, last, misted, ordinary, won } from './crowd-battle.ts';

// Fights at their most crowded, by the address's hash, which may end in "/noticed" for the room a
// notice takes from the screen.
const [kind, noticed] = location.hash.slice(1).split('/');
const KINDS = {
  crowd,
  ordinary: () => ordinary(),
  misted,
  last,
  // Snag is next, with another order where the mage's last one is.
  mage: () => ordinary('pc-0'),
  // From the rear row, with a foe in no weapon's reach but a thrown one's.
  unreached: () => ordinary('pc-2'),
  dying: () => won(true),
  wounded: () => won(false),
  aftermath: () => won(true),
};
const rows = (foe: string) => [0, 1, 2].map(() => Array<string>(8).fill(foe));
const build = KINDS[kind as keyof typeof KINDS];
render(
  <div class={noticed ? 'world-stage noticed' : 'world-stage'}>
    <div class="arena">
      {build ? (
        <FightScreen
          createBattle={build}
          presets={['auto', 'attack', 'defend', 'repeat']}
          canLeave={true}
          doneLabel="Back to the map"
          aftermath={kind === 'aftermath'}
          onDone={() => document.body.setAttribute('data-left', '')}
        />
      ) : (
        <SpectatorScreen
          setup={{
            kind: 'spectator',
            left: rows('veteran-soldier'),
            right: rows('thug-or-militia'),
            seed: 'crowd',
          }}
          onLeave={() => {}}
        />
      )}
    </div>
  </div>,
  document.body,
);
