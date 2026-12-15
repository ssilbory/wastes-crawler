import type { Passenger, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { aboard } from '../../game/cwn/wastes/passengers.ts';
import { putOff } from '../../game/cwn/wastes/parting.ts';
import { rigStats, type WastesContext } from '../../game/cwn/wastes/world.ts';
import { passengerNote } from '../../render/passenger-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { ConfirmButton } from '../confirm.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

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

/** Who rides with the crew, and the rig's seats they share (Chrome Wastes: Passengers). */
export function PassengersPanel(props: { ctx: WastesContext; world: WastesWorld; play: Play }) {
  const { ctx, world, play } = props;
  if (world.passengers.length === 0) return null;
  return (
    <section class="sheet" aria-label="Passengers">
      <h2>Passengers</h2>
      <p class="hint">
        {aboard(world)} of the rig’s {rigStats(ctx, world).crew} seats are taken. Passengers don’t
        fight.
      </p>
      <ul class="job-list">
        {world.passengers.map((p) => (
          <li key={p.id}>
            <PassengerEntry
              ctx={ctx}
              passenger={p}
              action="Put off"
              onPutOff={() => play((w) => putOff(ctx, w, p.id))}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
