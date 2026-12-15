import { useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { modsOf } from '../../game/cwn/vehicle-mods.ts';
import { buildMod, modOffers, removeMod } from '../../game/cwn/wastes/garage.ts';
import type { Payment } from '../../game/cwn/wastes/money.ts';
import { keptUp, modSlots } from '../../game/cwn/wastes/upkeep.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';
import { dollars } from './data.ts';
import { AceFitted, AceModPicker } from './AceMod.tsx';
import { cueDone } from '../sound.ts';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/**
 * The rig's mods (CWN 3.9.4, and the house chassis and engine tiers): what's on it and whether
 * it's kept up (2.8.3), stripping one off, and, at a garage, building new ones (2.8.2).
 */
export function GaragePanel(props: { ctx: WastesContext; world: WastesWorld; play: Play }) {
  const { ctx, world, play } = props;
  const [pay, setPay] = useState<Payment>('scrap');
  const all = modsOf(ctx.data, ctx.rules.vehicles);
  const kept = keptUp(ctx, world);
  const offers = modOffers(ctx, world);
  const garage = offers.some((o) => o.problem !== 'there’s no garage here');
  return (
    <section class="sheet" aria-label="Rig mods">
      <h2>Rig mods</h2>
      <p class="hint">
        {world.stash.components} special components. Each tech keeps up Int + Con + 3 × Fix mods
        they could build, the rig's and the crew's gear together; a Tinker keeps up twice as many,
        and factory-fitted mods need no upkeep. A mod without upkeep stops working, and a week
        without stops the rig.
      </p>
      {world.rig.mods.length === 0 && !world.rig.ace ? (
        <p>No mods yet.</p>
      ) : (
        <ul>
          {modSlots(world).map(({ id, factory, days }, i) => (
            <li key={`${id}-${i}`}>
              <strong>{all.find((m) => m.id === id)?.name ?? id}</strong>
              {factory ? ' · factory-fitted, no upkeep' : ''}
              {days ? ` · not kept up for ${days} day${days > 1 ? 's' : ''}` : ''}
              {!days && !kept.has(`${i}`) ? ' · no one to keep it up' : ''}{' '}
              <button type="button" onClick={() => play((w, rng) => removeMod(ctx, w, id, rng))}>
                Strip it
              </button>
            </li>
          ))}
          <AceFitted ctx={ctx} world={world} play={play} />
        </ul>
      )}
      {garage && (
        <>
          <h3>Garage</h3>
          <label>
            Pay in{' '}
            <select
              aria-label="Pay the garage in"
              value={pay}
              onChange={(e) => setPay((e.target as HTMLSelectElement).value as Payment)}
            >
              <option value="scrap">scrap</option>
              <option value="bullets">bullets</option>
              <option value="credits">credits</option>
            </select>
          </label>
          <ul>
            {offers.map((o) => (
              <li key={o.mod.id} title={o.mod.text}>
                <strong>{o.mod.name}</strong> · Fix-{o.mod.fix}/Drive-{o.mod.drive} · {o.components}{' '}
                components · {o.days} days · {dollars(o.dollars)}{' '}
                <button
                  type="button"
                  disabled={o.problem !== null}
                  onClick={() =>
                    play((w, rng) => cueDone(buildMod(ctx, w, o.mod.id, pay, rng), 'coin'))
                  }
                >
                  Build
                </button>
                {o.problem && <span class="hint"> {o.problem}</span>}
              </li>
            ))}
          </ul>
          <AceModPicker ctx={ctx} world={world} play={play} pay={pay} />
        </>
      )}
    </section>
  );
}
