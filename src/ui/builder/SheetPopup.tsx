import type { Character } from '../../data/schemas/index.ts';
import { Popup } from '../Popup.tsx';
import { SheetTabs } from './SheetTabs.tsx';

/** A character's sheet over the character list. */
export function SheetPopup(props: {
  character: Character;
  /** Where focus goes back to on closing; whatever had focus, if not given. */
  returnTo?: HTMLElement | null;
  onClose: () => void;
}) {
  return (
    <Popup
      size="screen"
      class="sheet-popup"
      label={`${props.character.name}'s sheet`}
      title={props.character.name}
      returnTo={props.returnTo}
      onClose={props.onClose}
    >
      <SheetTabs character={props.character} named />
    </Popup>
  );
}
