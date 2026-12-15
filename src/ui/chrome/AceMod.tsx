import { useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import {
  aceOffers,
  aceStripProblem,
  buildAceMod,
  stripAceMod,
} from '../../game/cwn/wastes/ace-mod.ts';
import type { Payment } from '../../game/cwn/wastes/money.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { modsOf } from '../../game/cwn/vehicle-mods.ts';
import { cueDone } from '../sound.ts';
import { dollars } from './data.ts';
import type { Play } from './ModBench.tsx';
import './mod-bench.css';

interface AceProps {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
}

/** Ace Driver 2's free mod on the rig (CWN 1.6.1), as a line of the rig's mods. */
export function AceFitted({ ctx, world, play }: AceProps) {
  const ace = world.rig.ace;
  if (!ace) return null;
  const driver = world.crew.find((o) => o.id === ace.driver);
  const problem = aceStripProblem(ctx, world);
  return (
    <li>
      <strong>{modsOf(ctx.data, ctx.rules.vehicles).find((m) => m.id === ace.mod)?.name}</strong>
      {driver
        ? ` · ${driver.name}’s free mod, no upkeep`
        : ' · not working: its Ace Driver is gone'}{' '}
      <button
        type="button"
        disabled={problem !== null}
        onClick={() => play((w, rng) => stripAceMod(ctx, w, rng))}
      >
        Strip it
      </button>
      {problem && <span class="hint"> {problem}</span>}
    </li>
  );
}

/** At a garage, the free mod an Ace Driver 2 can add to the rig, or swap (CWN 1.6.1). */
export function AceModPicker({ ctx, world, play, pay }: AceProps & { pay: Payment }) {
  const [id, setId] = useState('');
  const offers = aceOffers(ctx, world);
  const offer = offers.find((o) => o.mod.id === id) ?? offers.find((o) => !o.problem) ?? offers[0];
  if (!offer) return null;
  return (
    <div class="mod-bench" role="group" aria-label="Ace Driver's free mod">
      <h3>Ace Driver’s free mod</h3>
      <p class="hint">
        One mod for the rent alone, with no upkeep, working while its driver is in the crew. A week
        changes it for another.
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
            play((w, rng) => cueDone(buildAceMod(ctx, w, offer.mod.id, pay, rng), 'coin'))
          }
        >
          {world.rig.ace ? 'Change to' : 'Add'} {offer.mod.name}
        </button>
      </div>
    </div>
  );
}
