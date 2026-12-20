import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { abandonVehicle, assignDriver, setRiders } from '../../game/cwn/wastes/fleet.ts';
import { mendVehicle, repairVehicle, sellVehicle } from '../../game/cwn/wastes/fleet-garage.ts';
import type { Payment } from '../../game/cwn/wastes/money.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { fleetRows, type FleetRow } from '../../render/fleet-view.ts';
import { dollars } from '../../render/money-text.ts';
import type { Rng } from '../../rules/rng.ts';
import { ConfirmButton } from '../confirm.tsx';
import { cueDone } from '../sound.ts';
import { ListDetail, lines } from './ListDetail.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** Who drives a vehicle and who rides in it, picked from the operators of its group. */
function Seats(props: { ctx: WastesContext; row: FleetRow; play: Play }) {
  const { ctx, row, play } = props;
  const riders = row.picks.filter((p) => p.id !== row.driver);
  return (
    <div class="fleet-seats">
      <label>
        <span>Driver</span>
        <select
          aria-label={`Driver: ${row.name}`}
          disabled={row.seats !== null}
          title={row.seats ?? undefined}
          value={row.driver ?? ''}
          onChange={(e) =>
            play((w) => assignDriver(ctx, w, row.uid, e.currentTarget.value || null))
          }
        >
          <option value="">No one: towed</option>
          {row.picks.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      {riders.length > 0 && (
        <fieldset disabled={(row.seats ?? row.ride) !== null} title={row.ride ?? undefined}>
          <legend>Riders</legend>
          {riders.map((p) => (
            <label key={p.id}>
              <input
                type="checkbox"
                checked={row.riders.includes(p.id)}
                onChange={(e) => {
                  const on = e.currentTarget.checked;
                  const next = on ? [...row.riders, p.id] : row.riders.filter((id) => id !== p.id);
                  play((w) => setRiders(ctx, w, row.uid, next));
                }}
              />
              {p.name}
            </label>
          ))}
        </fieldset>
      )}
      {(row.seats ?? row.ride) && <p class="hint">{row.seats ?? row.ride}</p>}
    </div>
  );
}

/**
 * The crew's kept vehicles (Kept vehicles): each one's state and seats, its mods, and the garage's
 * repair, mending, and purchase, or leaving one behind.
 */
export function FleetPanel(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  pay: Payment;
  /** Opens the garage's mods on this vehicle. */
  onMods: (uid: string) => void;
}) {
  const { ctx, world, play, pay, onMods } = props;
  return (
    <ListDetail
      label="Vehicles"
      items={fleetRows(ctx, world)}
      empty="No kept vehicles. A vehicle taken from a raider camp joins the convoy here."
      note="A vehicle with no driver is towed: the rig and each driven vehicle tow one. A driven one burns its own fuel and fights beside the rig."
      text={(row) => (
        <>
          {lines(row.text)}
          <Seats ctx={ctx} row={row} play={play} />
        </>
      )}
      actions={(row) => (
        <>
          <button type="button" aria-label={`Mods: ${row.name}`} onClick={() => onMods(row.uid)}>
            Mods
          </button>
          <button
            type="button"
            disabled={row.repair.problem !== null}
            title={row.repair.problem ?? undefined}
            onClick={() => play((w) => cueDone(repairVehicle(ctx, w, row.uid, pay), 'coin'))}
          >
            Repair · {dollars(row.repair.price)}
          </button>
          <button
            type="button"
            disabled={row.mend.problem !== null}
            title={row.mend.problem ?? undefined}
            onClick={() => play((w) => cueDone(mendVehicle(ctx, w, row.uid, pay), 'coin'))}
          >
            Mend · {dollars(row.mend.price)}
          </button>
          <ConfirmButton
            label={`Sell vehicle: ${row.name}`}
            confirm={`Sell it for ${dollars(row.sell.price)}`}
            disabled={row.sell.problem !== null}
            title={row.sell.problem ?? undefined}
            onConfirm={() => play((w) => cueDone(sellVehicle(ctx, w, row.uid), 'coin'))}
          >
            Sell · {dollars(row.sell.price)}
          </ConfirmButton>
          <ConfirmButton
            class="secondary"
            label={`Leave behind: ${row.name}`}
            confirm="Leave it for good"
            disabled={row.leave !== null}
            title={row.leave ?? undefined}
            onConfirm={() => play((w) => abandonVehicle(ctx, w, row.uid))}
          >
            Leave behind
          </ConfirmButton>
          {(row.sell.problem ?? row.leave) && <p class="hint">{row.sell.problem ?? row.leave}</p>}
        </>
      )}
    />
  );
}
