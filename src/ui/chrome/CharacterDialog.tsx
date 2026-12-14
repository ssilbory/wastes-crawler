import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import type { Rng } from '../../rules/rng.ts';
import { SheetDialog } from '../world/SheetDialog.tsx';
import { CrewInventory } from './CrewInventory.tsx';
import { hasLevelChoices, levelProgress } from './level-progress.ts';
import { OperatorSheet, sheetOf } from './OperatorSheet.tsx';

/** An operator's sheet and inventory, and the way to their level ups when the crew is at the rig. */
export function CharacterDialog(props: {
  character: Operator;
  world: WastesWorld;
  play: (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
  onClose: () => void;
  onCrew: (() => void) | null;
}) {
  const { character, onCrew } = props;
  const inventory = <CrewInventory operator={character} world={props.world} play={props.play} />;
  return (
    <SheetDialog title="Characters" onClose={props.onClose}>
      <OperatorSheet view={sheetOf(character)} inventory={inventory}>
        <p>{levelProgress(character)}</p>
        {onCrew ? (
          <button
            type="button"
            onClick={() => {
              props.onClose();
              onCrew();
              // The sheet's opener may disappear when we switch screens.
              requestAnimationFrame(() => {
                const picks = document.getElementById(`crew-level-${character.id}`);
                (picks ?? document.getElementById('crew-levels'))?.focus();
              });
            }}
          >
            {hasLevelChoices(character) ? 'Spend level-up points and picks' : 'View level ups'}
          </button>
        ) : (
          <p class="hint">Return to the rig to manage level ups under Crew and rig.</p>
        )}
      </OperatorSheet>
    </SheetDialog>
  );
}
