import { useEffect, useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { hasVehicle, type VehicleRef } from '../../game/cwn/wastes/chassis.ts';
import { buildMod, garageHere, hostProblem } from '../../game/cwn/wastes/garage.ts';
import type { Payment } from '../../game/cwn/wastes/money.ts';
import { removeMod, stripAceMod } from '../../game/cwn/wastes/strip.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import {
  garageReason,
  garageRows,
  garageTargets,
  roomLine,
  type GarageRow,
} from '../../render/garage-rows.ts';
import type { Rng } from '../../rules/rng.ts';
import { cueDone } from '../sound.ts';
import { AceModPicker } from './AceMod.tsx';
import { FleetPanel } from './FleetPanel.tsx';
import { ListDetail, lines } from './ListDetail.tsx';
import { InstalledVehicle } from './RigView.tsx';
import { PaySelect } from './PaySelect.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** Which vehicle the garage works on: the rig, then each kept vehicle by model and state. */
function VehiclePick(props: {
  ctx: WastesContext;
  world: WastesWorld;
  value: VehicleRef;
  onChange: (ref: VehicleRef) => void;
}) {
  return (
    <label class="garage-pick">
      <span>Work on</span>
      <select
        aria-label="Vehicle to work on"
        value={props.value}
        onChange={(e) => props.onChange(e.currentTarget.value)}
      >
        {garageTargets(props.ctx, props.world).map((t) => (
          <option key={t.ref} value={t.ref}>
            {t.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/**
 * The mods of the rig or a kept vehicle (CWN 3.9.4, and the house chassis and engine tiers):
 * what's on it and whether it's kept up (2.8.3), stripping one off, and, at a garage, building new
 * ones (2.8.2); and the kept vehicles (FleetPanel).
 */
export function GaragePanel(props: { ctx: WastesContext; world: WastesWorld; play: Play }) {
  const { ctx, world, play } = props;
  const [pay, setPay] = useState<Payment>('scrap');
  const [picked, setPicked] = useState<VehicleRef>('rig');
  const target = hasVehicle(world, picked) ? picked : 'rig';
  const garage = garageHere(ctx, world) !== null;
  const parked = hostProblem(world, target);
  const blocked = garageReason(world, target);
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
        ? cueDone(buildMod(ctx, w, does.id, pay, rng, target), 'coin')
        : does.kind === 'strip'
          ? removeMod(ctx, w, does.id, rng, target)
          : stripAceMod(ctx, w, rng, target),
    );
  const openMods = (uid: string) => {
    setPicked(uid);
    setView('mods');
  };
  return (
    <section
      class={`panel wastes-panel ${cars ? 'rig-fleet' : 'rig-garage'}`}
      aria-label={cars ? 'Kept vehicles' : 'Vehicle mods'}
    >
      <h2 class="sr-only">{cars ? 'Kept vehicles' : 'Vehicle mods'}</h2>
      {!cars && (
        <InstalledVehicle
          ctx={ctx}
          world={world}
          target={target}
          detail={roomLine(ctx, world, target)}
        />
      )}
      <div class="wastes-panel-head">
        {world.fleet.length > 0 && (
          <span role="group" aria-label="Show">
            {(['mods', 'vehicles'] as const).map((v) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
                {v === 'mods' ? 'Mods' : `Vehicles · ${world.fleet.length}`}
              </button>
            ))}
          </span>
        )}
        {!cars && world.fleet.length > 0 && (
          <VehiclePick ctx={ctx} world={world} value={target} onChange={setPicked} />
        )}
        {!cars && (
          <span class="garage-parts">
            {world.stash.components} <span>special </span>components
          </span>
        )}
        {blocked && !cars ? (
          <span class="hint">{blocked}</span>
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
        <FleetPanel ctx={ctx} world={world} play={play} pay={pay} onMods={openMods} />
      ) : (
        <ListDetail
          label="Vehicle mods"
          items={garageRows(ctx, world, target)}
          empty="No mods yet."
          note="Each tech keeps up Int + Con + 3 × Fix mods they could build, the vehicles' and the crew's gear together; a Tinker keeps up twice as many, and factory-fitted mods need no upkeep. A mod without upkeep stops working, and a week without stops the vehicle."
          text={(row) =>
            row.does.kind === 'ace' ? (
              <AceModPicker ctx={ctx} world={world} play={play} pay={pay} target={target} />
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
