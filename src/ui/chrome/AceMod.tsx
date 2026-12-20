import { useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { aceOffers, buildAceMod } from '../../game/cwn/wastes/ace-mod.ts';
import { hostOf, type VehicleRef } from '../../game/cwn/wastes/chassis.ts';
import type { Payment } from '../../game/cwn/wastes/money.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { cueDone } from '../sound.ts';
import { dollars } from './data.ts';
import type { Play } from './ModBench.tsx';
import './mod-bench.css';

interface AceProps {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
}

/** At a garage, the free mod an Ace Driver 2 can add to a vehicle, or swap (CWN 1.6.1). */
export function AceModPicker(props: AceProps & { pay: Payment; target: VehicleRef }) {
  const { ctx, world, play, pay, target } = props;
  const [id, setId] = useState('');
  const offers = aceOffers(ctx, world, target);
  const offer = offers.find((o) => o.mod.id === id) ?? offers.find((o) => !o.problem) ?? offers[0];
  if (!offer) return null;
  return (
    <div class="mod-bench">
      <p class="hint">
        One mod to a vehicle for the rent alone, with no upkeep, working while its driver is aboard.
        A week changes it for another.
      </p>
      <label>
        Free mod
        <select value={offer.mod.id} onChange={(e) => setId(e.currentTarget.value)}>
          {offers.map((o) => (
            <option key={o.mod.id} value={o.mod.id}>
              {o.mod.name}
            </option>
          ))}
        </select>
      </label>
      <p>
        {offer.days} days · {dollars(offer.dollars)} rent
      </p>
      <p class="hint">{offer.mod.text}</p>
      {offer.problem && <p class="hint">Can’t build it: {offer.problem}.</p>}
      <div class="actions">
        <button
          type="button"
          disabled={offer.problem !== null}
          onClick={() =>
            play((w, rng) => cueDone(buildAceMod(ctx, w, offer.mod.id, pay, rng, target), 'coin'))
          }
        >
          {hostOf(world, target).ace ? 'Change to' : 'Add'} {offer.mod.name}
        </button>
      </div>
    </div>
  );
}
