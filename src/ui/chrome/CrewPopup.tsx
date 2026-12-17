import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { hudCrew } from '../../render/campaign-view.ts';
import { Pager } from '../Pager.tsx';
import { Popup } from '../Popup.tsx';
import type { OpenSheet } from './CharacterDialog.tsx';

/** The whole crew's hit points, where they don't fit the screen's own bar or strip. */
export function CrewPopup(props: {
  world: WastesWorld;
  onClose: () => void;
  /** Opens the sheet of whoever is picked. */
  onCharacter?: OpenSheet;
}) {
  const { onClose, onCharacter } = props;
  return (
    <Popup size="screen" label="Crew" title="Crew" onClose={onClose}>
      <Pager
        label="The crew’s hit points"
        items={hudCrew(props.world)}
        keyOf={(m) => m.id}
        row={(m) => <span class={m.hurt ? 'hud-warn' : undefined}>{m.text}</span>}
        onSelect={
          onCharacter &&
          ((id) => {
            onClose();
            onCharacter(id);
          })
        }
      />
    </Popup>
  );
}
