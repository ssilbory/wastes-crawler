import type { Battle } from '../../game/combat/types.ts';
import type { KnownFoe } from '../../render/bestiary-view.ts';
import type { Reach } from '../../render/fight-reach.ts';
import { fighterRows } from '../../render/fighters-view.ts';
import { lines, ListDetail } from '../ListDetail.tsx';
import { Popup } from '../Popup.tsx';

/** Everyone in the fight, in turn order, with all that the field's small cards leave out. */
export function FightersWindow(props: {
  battle: Battle;
  reach: ReadonlyMap<string, Reach> | undefined;
  known: readonly KnownFoe[];
  onClose: () => void;
}) {
  return (
    <Popup size="screen" label="Fighters" title="Fighters" onClose={props.onClose}>
      <ListDetail
        label="Fighters"
        items={fighterRows(props.battle, props.reach, props.known)}
        text={(f) => lines(f.text)}
      />
    </Popup>
  );
}
