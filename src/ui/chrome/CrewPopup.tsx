import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { hudCrew, hudGuards } from '../../render/campaign-view.ts';
import { Pager } from '../Pager.tsx';
import { Popup } from '../Popup.tsx';
import type { OpenSheet } from './CharacterDialog.tsx';

/** The whole crew's hit points, and the guards', where they don't fit the screen's own bar or strip. */
export function CrewPopup(props: {
  ctx: WastesContext;
  world: WastesWorld;
  onClose: () => void;
  /** Opens the sheet of whoever is picked. */
  onCharacter?: OpenSheet;
}) {
  const { ctx, world, onClose, onCharacter } = props;
  const guards = hudGuards(ctx, world);
  return (
    <Popup size="screen" label="Crew" title="Crew" onClose={onClose}>
      <Pager
        label="The crew’s hit points"
        items={[...hudCrew(world), ...guards]}
        keyOf={(m) => m.id}
        row={(m) => <span class={m.hurt ? 'hud-warn' : undefined}>{m.text}</span>}
        onSelect={
          onCharacter &&
          ((id) => {
            // A guard has no sheet to open.
            if (guards.some((g) => g.id === id)) return;
            onClose();
            onCharacter(id);
          })
        }
      />
    </Popup>
  );
}
