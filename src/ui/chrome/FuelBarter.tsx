import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { barterFuel, barterLeft, barterScrap } from '../../game/cwn/wastes/barter.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { cueDone } from '../sound.ts';

/** A trade post bartering a little fuel a day for scrap (Sam's call, Fuel). */
export function FuelBarter(props: {
  ctx: WastesContext;
  world: WastesWorld;
  /** How much to barter for, as typed. */
  units: string;
  onUnits: (units: string) => void;
  play: (action: (w: WastesWorld) => string | null) => void;
}) {
  const { ctx, world, play } = props;
  const left = barterLeft(ctx, world);
  if (left === null) return null;
  const units = Number(props.units);
  const fits = Number.isFinite(units) && units > 0 && units <= left + 1e-9;
  const perDay = ctx.content.fuel.barter.unitsPerDay;
  return (
    <div role="group" aria-label="Fuel barter">
      <p class="hint">The trade post barters up to {perDay} units of fuel a day for scrap.</p>
      {left > 1e-9 ? (
        <div class="actions">
          <label class="field">
            Units to barter
            <input
              type="number"
              inputMode="decimal"
              min={0}
              max={left}
              step="any"
              value={props.units}
              onInput={(e) => props.onUnits(e.currentTarget.value)}
            />
          </label>
          <button
            type="button"
            disabled={!fits}
            onClick={() => play((w) => cueDone(barterFuel(ctx, w, units), 'coin'))}
          >
            {fits ? `Trade ${barterScrap(ctx, world, units)} scrap for fuel` : 'Trade for fuel'}
          </button>
        </div>
      ) : (
        <p class="hint">No more fuel to trade today, or no room for it.</p>
      )}
    </div>
  );
}
