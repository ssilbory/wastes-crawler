import type { SaleRow } from '../../render/vehicle-sale-rows.ts';
import { WarnButton } from '../WarnButton.tsx';
import { lines } from '../ListDetail.tsx';
import './refit.css';

/** A new vehicle a garage sells: why it can't be bought, its numbers, and what it is. */
export function VehicleForSale({ row }: { row: SaleRow }) {
  return (
    <>
      {row.problem && <p class="hint">Can’t buy it now: {row.problem}</p>}
      <dl class="refit-changes" aria-label={`Numbers: ${row.name}`}>
        {row.numbers.map(({ name, value }) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {lines(row.text)}
    </>
  );
}

/** Its Buy button, which first says so when the rig would be stuck with it. */
export function BuyVehicle({ row, onBuy }: { row: SaleRow; onBuy: () => void }) {
  return (
    <WarnButton
      key={row.key}
      heading={`Buy a ${row.name.toLowerCase()}`}
      warning={row.warning}
      ask={false}
      confirm={`Buy it for ${row.price}`}
      keep="Don’t buy it"
      label={`Buy: ${row.name}`}
      disabled={row.problem !== null}
      title={row.problem ?? undefined}
      onConfirm={onBuy}
    >
      Buy · {row.price}
    </WarnButton>
  );
}
