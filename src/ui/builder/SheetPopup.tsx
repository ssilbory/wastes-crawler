import type { Character } from '../../data/schemas/index.ts';
import { Popup } from '../Popup.tsx';
import { CharacterSheet } from './Sheet.tsx';

/** A character's sheet over the character list, scrolling on its own. */
export function SheetPopup(props: {
  character: Character;
  /** Where focus goes back to on closing; whatever had focus, if not given. */
  returnTo?: HTMLElement | null;
  onClose: () => void;
}) {
  return (
    <Popup
      size="screen"
      scrolls
      class="sheet-popup"
      label={`${props.character.name}'s sheet`}
      returnTo={props.returnTo}
      onClose={props.onClose}
    >
      <CharacterSheet character={props.character} />
    </Popup>
  );
}
