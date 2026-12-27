import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { fuelPrice, fuelSpace } from '../../game/cwn/wastes/fuel.ts';
import { walking } from '../../game/cwn/wastes/party.ts';
import { refuel, type Payment } from '../../game/cwn/wastes/travel.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { cueDone } from '../sound.ts';

export function FuelPurchase(props: {
  ctx: WastesContext;
  world: WastesWorld;
  credits: boolean | undefined;
  payment: Payment;
  onPayment: (pay: Payment) => void;
  /** How much to buy, as typed. */
  units: string;
  onUnits: (units: string) => void;
  play: (action: (w: WastesWorld) => string | null) => void;
}) {
  const { ctx, world, play, credits } = props;
  const pay = props.payment === 'credits' && !credits ? 'bullets' : props.payment;
  const { fuel, spare } = fuelSpace(ctx, world);
  const room = fuel + spare;
  const units = Number(props.units);
  const fits = Number.isFinite(units) && units > 0 && units <= room + 1e-9;
  const price = fits ? fuelPrice(ctx, world, Math.min(units, room)) : 0;
  const cost =
    pay === 'credits'
      ? `$${price} credits`
      : `${Math.ceil(price / ctx.content.currency[pay === 'bullets' ? 'bullet' : 'scrap'])} ${pay}`;
  return (
    <div class="actions" role="group" aria-label="Fuel">
      <button type="button" onClick={() => play((w) => cueDone(refuel(ctx, w, pay), 'coin'))}>
        {walking(world) ? 'Fill the jerrycans' : 'Fill up'}
      </button>
      <select
        aria-label="Pay in"
        value={pay}
        onChange={(e) => props.onPayment(e.currentTarget.value as Payment)}
      >
        <option value="bullets">bullets</option>
        <option value="scrap">scrap</option>
        {credits && <option value="credits">credits</option>}
      </select>
      {room > 1e-9 && (
        <>
          <label class="field">
            Fuel units
            <input
              type="number"
              inputMode="decimal"
              min={0}
              max={room}
              step="any"
              value={props.units}
              onInput={(e) => props.onUnits(e.currentTarget.value)}
            />
          </label>
          <button
            type="button"
            disabled={!fits}
            onClick={() => play((w) => cueDone(refuel(ctx, w, pay, units), 'coin'))}
          >
            {fits ? `Buy fuel for ${cost}` : 'Buy fuel'}
          </button>
        </>
      )}
    </div>
  );
}
