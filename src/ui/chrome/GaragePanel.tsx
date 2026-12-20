import { useEffect, useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { buildMod, garageHere } from '../../game/cwn/wastes/garage.ts';
import type { Payment } from '../../game/cwn/wastes/money.ts';
import { removeMod, stripAceMod } from '../../game/cwn/wastes/strip.ts';
import { needsRig } from '../../game/cwn/wastes/party.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import { rigReason } from '../../render/split-view.ts';
import { garageRows, type GarageRow } from '../../render/service-rows.ts';
import type { Rng } from '../../rules/rng.ts';
import { cueDone } from '../sound.ts';
import { AceModPicker } from './AceMod.tsx';
import { FleetPanel } from './FleetPanel.tsx';
import { ListDetail, lines } from './ListDetail.tsx';
import { InstalledRig } from './RigView.tsx';
import { PaySelect } from './PaySelect.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/**
 * The rig's mods (CWN 3.9.4, and the house chassis and engine tiers): what's on it and whether
 * it's kept up (2.8.3), stripping one off, and, at a garage, building new ones (2.8.2); and the
 * kept vehicles (FleetPanel).
 */
export function GaragePanel(props: { ctx: WastesContext; world: WastesWorld; play: Play }) {
  const { ctx, world, play } = props;
  const [pay, setPay] = useState<Payment>('scrap');
  const garage = garageHere(ctx, world) !== null;
  const parked = needsRig(world);
  const [view, setView] = useState<'mods' | 'vehicles'>('mods');
  const cars = view === 'vehicles' && world.fleet.length > 0;
  const none = world.fleet.length === 0;
  // The last vehicle sold or left: the next one kept opens on the mods again.
  useEffect(() => {
    if (none) setView('mods');
  }, [none]);
  const run = ({ does }: GarageRow) =>
    play((w, rng) =>
      does.kind === 'build'
        ? cueDone(buildMod(ctx, w, does.id, pay, rng), 'coin')
        : does.kind === 'strip'
          ? removeMod(ctx, w, does.id, rng)
          : stripAceMod(ctx, w, rng),
    );
  return (
    <section
      class={`panel wastes-panel ${cars ? 'rig-fleet' : 'rig-garage'}`}
      aria-label={cars ? 'Kept vehicles' : 'Rig mods'}
    >
      <h2 class="sr-only">{cars ? 'Kept vehicles' : 'Rig mods'}</h2>
      {!cars && <InstalledRig ctx={ctx} world={world} />}
      <div class="wastes-panel-head">
        {world.fleet.length > 0 && (
          <span role="group" aria-label="Show">
            {(['mods', 'vehicles'] as const).map((v) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
                {v === 'mods' ? 'Rig mods' : `Vehicles · ${world.fleet.length}`}
              </button>
            ))}
          </span>
        )}
        {!cars && <span>{world.stash.components} special components</span>}
        {parked && !cars ? (
          <span class="hint">{rigReason(world)}</span>
        ) : garage ? (
          <PaySelect
            label="Pay in"
            name="Pay the garage in"
            pays={['scrap', 'bullets', 'credits']}
            value={pay}
            onChange={setPay}
          />
        ) : (
          !cars && <span class="hint">New mods are built at a garage.</span>
        )}
      </div>
      {cars ? (
        <FleetPanel ctx={ctx} world={world} play={play} pay={pay} />
      ) : (
        <ListDetail
          label="Rig mods"
          items={garageRows(ctx, world)}
          empty="No mods yet."
          note="Each tech keeps up Int + Con + 3 × Fix mods they could build, the rig's and the crew's gear together; a Tinker keeps up twice as many, and factory-fitted mods need no upkeep. A mod without upkeep stops working, and a week without stops the rig."
          text={(row) =>
            row.does.kind === 'ace' ? (
              <AceModPicker ctx={ctx} world={world} play={play} pay={pay} />
            ) : (
              <>
                {lines(row.text)}
                {row.does.problem && row.does.problem !== parked && (
                  <p class="hint">Can’t do it now: {row.does.problem}.</p>
                )}
              </>
            )
          }
          actions={(row) =>
            row.does.kind !== 'ace' && (
              <button type="button" disabled={row.does.problem !== null} onClick={() => run(row)}>
                {row.does.kind === 'build' ? 'Build' : 'Strip it'}
              </button>
            )
          }
        />
      )}
    </section>
  );
}
