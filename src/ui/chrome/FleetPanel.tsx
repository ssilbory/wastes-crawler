import { useState } from 'preact/hooks';
import type { FleetVehicle, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { abandonVehicle, assignDriver, setRiders } from '../../game/cwn/wastes/fleet.ts';
import { mendVehicle, repairVehicle, sellVehicle } from '../../game/cwn/wastes/fleet-garage.ts';
import type { Payment } from '../../game/cwn/wastes/money.ts';
import { buyVehicle } from '../../game/cwn/wastes/vehicle-sale.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { fleetRows, type FleetRow } from '../../render/fleet-view.ts';
import { dollars } from '../../render/money-text.ts';
import { saleRows, type SaleRow } from '../../render/vehicle-sale-rows.ts';
import type { Rng } from '../../rules/rng.ts';
import { cueDone } from '../sound.ts';
import { WarnButton } from '../WarnButton.tsx';
import { ListDetail, lines } from '../ListDetail.tsx';
import { BuyVehicle, VehicleForSale } from './VehicleForSale.tsx';
import './fleet.css';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** Who drives a vehicle, picked from the operators of its group. */
function Driver(props: { ctx: WastesContext; row: FleetRow; play: Play }) {
  const { ctx, row, play } = props;
  return (
    <>
      <label class="fleet-seat">
        <span>Driver </span>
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
      {row.seats && <p class="hint">{row.seats}</p>}
    </>
  );
}

/**
 * Who rides in a vehicle beside its driver: each a block of its own, so a long crew turns onto the
 * next page.
 */
function Riders(props: { ctx: WastesContext; row: FleetRow; play: Play }) {
  const { ctx, row, play } = props;
  const riders = row.picks.filter((p) => p.id !== row.driver);
  const blocked = row.seats ?? row.ride;
  return (
    <>
      {!row.seats && row.ride && <p class="hint">{row.ride}</p>}
      {riders.length > 0 && <p>Riders:</p>}
      {riders.map((p) => (
        <label key={p.id} class="fleet-seat">
          <input
            type="checkbox"
            aria-label={`Rides in ${row.name}: ${p.name}`}
            disabled={blocked !== null}
            checked={row.riders.includes(p.id)}
            onChange={(e) => {
              const on = e.currentTarget.checked;
              const next = on ? [...row.riders, p.id] : row.riders.filter((id) => id !== p.id);
              play((w) => setRiders(ctx, w, row.uid, next));
            }}
          />{' '}
          {p.name}
        </label>
      ))}
    </>
  );
}

interface FleetProps {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  pay: Payment;
  /** Opens the garage's mods on this vehicle. */
  onMods: (uid: string) => void;
  /** Opens its fittings and guns. */
  onRefit: (uid: string) => void;
}

/**
 * A kept vehicle (Kept vehicles): its state and seats, its mods and fittings, and the garage's
 * repair, mending, and purchase, or leaving it behind.
 */
function KeptVehicle(props: Omit<FleetProps, 'world'> & { row: FleetRow }) {
  const { ctx, row, play, pay, onMods, onRefit } = props;
  return (
    <>
      <Driver ctx={ctx} row={row} play={play} />
      {lines(row.text)}
      <p class="fleet-seat">
        <button type="button" aria-label={`Mods: ${row.name}`} onClick={() => onMods(row.uid)}>
          Mods
        </button>{' '}
        <button
          type="button"
          aria-label={`Fittings and guns: ${row.name}`}
          onClick={() => onRefit(row.uid)}
        >
          Fittings and guns
        </button>
      </p>
      {(row.sell.problem ?? row.leave) && <p class="hint">{row.sell.problem ?? row.leave}</p>}
      <p class="fleet-seat">
        <button
          type="button"
          disabled={row.repair.problem !== null}
          title={row.repair.problem ?? undefined}
          onClick={() => play((w) => cueDone(repairVehicle(ctx, w, row.uid, pay), 'coin'))}
        >
          Repair · {dollars(row.repair.price)}
        </button>
      </p>
      <p class="fleet-seat">
        <button
          type="button"
          disabled={row.mend.problem !== null}
          title={row.mend.problem ?? undefined}
          onClick={() => play((w) => cueDone(mendVehicle(ctx, w, row.uid, pay), 'coin'))}
        >
          Mend · {dollars(row.mend.price)}
        </button>
      </p>
      <p class="fleet-seat">
        <WarnButton
          heading={`Sell the ${row.name}`}
          warning={row.loses}
          label={`Sell vehicle: ${row.name}`}
          confirm={`Sell it for ${dollars(row.sell.price)}`}
          disabled={row.sell.problem !== null}
          title={row.sell.problem ?? undefined}
          onConfirm={() => play((w) => cueDone(sellVehicle(ctx, w, row.uid), 'coin'))}
        >
          Sell · {dollars(row.sell.price)}
        </WarnButton>
      </p>
      <Riders ctx={ctx} row={row} play={play} />
      <p class="fleet-seat">
        <WarnButton
          heading={`Leave the ${row.name} behind`}
          warning={row.loses}
          class="secondary"
          label={`Leave behind: ${row.name}`}
          confirm="Leave it for good"
          disabled={row.leave !== null}
          title={row.leave ?? undefined}
          onConfirm={() => play((w) => abandonVehicle(ctx, w, row.uid))}
        >
          Leave behind
        </WarnButton>
      </p>
    </>
  );
}

/** The crew's kept vehicles, then, at a garage, the new ones it sells (Buying vehicles). */
export function FleetPanel(props: FleetProps) {
  const { ctx, world, play, pay } = props;
  const [bought, setBought] = useState<{ key: string; open: true } | null>(null);
  const buy = (row: SaleRow) =>
    play((w) => {
      const why = buyVehicle(ctx, w, row.model, pay);
      // The newest vehicle is last in the fleet; its row has its driver to pick.
      if (!why) setBought({ key: (w.fleet.at(-1) as FleetVehicle).uid, open: true });
      return cueDone(why, 'coin');
    });
  return (
    <ListDetail<FleetRow | SaleRow>
      label="Vehicles"
      items={[...fleetRows(ctx, world), ...saleRows(ctx, world, pay)]}
      show={bought}
      empty="No kept vehicles. A vehicle taken from a raider camp joins the convoy here, and garages sell new ones."
      note="A vehicle with no driver is towed: the rig and each driven vehicle tow one. A driven one burns its own fuel and fights beside the rig."
      text={(row) =>
        'uid' in row ? <KeptVehicle {...props} row={row} /> : <VehicleForSale row={row} />
      }
      actions={(row) => 'model' in row && <BuyVehicle row={row} onBuy={() => buy(row)} />}
    />
  );
}
