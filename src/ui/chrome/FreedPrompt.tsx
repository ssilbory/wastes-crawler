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
import { makeRoomLabel } from '../../render/passenger-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { PagedCard } from '../PagedCard.tsx';
import './wastes-page.css';
import { PassengerEntry } from './PassengerEntry.tsx';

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
  const room = seatFree(ctx, world);
  return (
    <PagedCard
      label="A freed captive"
      heading={`${name} is free`}
      foot={
        <>
          {room && (
            <button type="button" onClick={() => play((w, rng) => takeFreed(ctx, w, rng))}>
              Take them along
            </button>
          )}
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
        </>
      }
    >
      <p>
        {name} would ride with the crew to {homeOf(ctx, c).site.name}
        {room ? '.' : ', but every seat in the rig is taken.'}
      </p>
      {!room && (
        <ul class="job-list">
          {world.passengers.map((p) => (
            <li key={p.id}>
              <PassengerEntry
                ctx={ctx}
                passenger={p}
                action={makeRoomLabel(p)}
                onPutOff={() => play((w, rng) => makeRoom(ctx, w, rng, p.id))}
              />
            </li>
          ))}
        </ul>
      )}
    </PagedCard>
  );
}
