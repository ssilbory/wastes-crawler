import type { Passenger } from '../../data/schemas/cwn/index.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { passengerNote } from '../../render/passenger-view.ts';
import { ConfirmButton } from '../confirm.tsx';

/** One passenger: how hurt they are, where they're bound, and putting them off, asked first. */
export function PassengerEntry(props: {
  ctx: WastesContext;
  passenger: Passenger;
  /** What the first button says. */
  action: string;
  onPutOff: () => void;
}) {
  const note = passengerNote(props.ctx, props.passenger);
  return (
    <>
      <p>
        <strong>{note.name}</strong> · HP {note.hp}/{note.maxHp}
      </p>
      <p>{note.bound}</p>
      <ConfirmButton
        class="secondary"
        label={`${props.action}: ${note.name}`}
        confirm={note.warning}
        onConfirm={props.onPutOff}
      >
        {props.action}
      </ConfirmButton>
    </>
  );
}
