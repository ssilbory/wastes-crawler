import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import {
  captiveName,
  freedWaiting,
  homeOf,
  partWithFreed,
  takeFreed,
} from '../../game/cwn/wastes/captives.ts';
import { makeRoom } from '../../game/cwn/wastes/parting.ts';
import { seatFree } from '../../game/cwn/wastes/passengers.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';
import { PopOut } from '../world/PopOut.tsx';
import { PassengerEntry } from './PassengersPanel.tsx';

/**
 * A captive freed with every seat taken (docs/rules-adaptation.md, Chrome Wastes: Rescues): put a
 * passenger off to take them along, or let them go their own way.
 */
export function FreedPrompt(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: (fn: (w: WastesWorld, rng: Rng) => string | null) => void;
}) {
  const { ctx, world, play } = props;
  const c = freedWaiting(ctx, world);
  if (!c || world.encounter || world.over) return null;
  const name = captiveName(c);
  return (
    <PopOut label="A freed captive" modal>
      <section class="sheet" aria-label="A freed captive">
        <h2>{name} is free</h2>
        <p>
          {name} would ride with the crew to {homeOf(ctx, c).site.name}
          {seatFree(ctx, world) ? '.' : ', but every seat in the rig is taken.'}
        </p>
        {seatFree(ctx, world) ? (
          <button type="button" onClick={() => play((w, rng) => takeFreed(ctx, w, rng))}>
            Take them along
          </button>
        ) : (
          <ul class="job-list">
            {world.passengers.map((p) => (
              <li key={p.id}>
                <PassengerEntry
                  ctx={ctx}
                  passenger={p}
                  action="Put off to make room"
                  onPutOff={() => play((w, rng) => makeRoom(ctx, w, rng, p.id))}
                />
              </li>
            ))}
          </ul>
        )}
        <div class="actions">
          <button
            type="button"
            class="secondary"
            onClick={() =>
              play((w) => {
                partWithFreed(ctx, w);
                return null;
              })
            }
          >
            Let them go their own way
          </button>
        </div>
      </section>
    </PopOut>
  );
}
