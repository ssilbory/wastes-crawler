import { useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { hasVehicle, type VehicleRef } from '../../game/cwn/wastes/chassis.ts';
import { buildMod, garageHere } from '../../game/cwn/wastes/garage.ts';
import type { Payment } from '../../game/cwn/wastes/money.ts';
import { removeMod, stripAceMod } from '../../game/cwn/wastes/strip.ts';
import { refitProblem } from '../../game/cwn/wastes/refit.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import {
  garageReason,
  garageRows,
  garageTargets,
  roomLine,
  workProblem,
  type GarageRow,
} from '../../render/garage-rows.ts';
import type { Rng } from '../../rules/rng.ts';
import { cueDone } from '../sound.ts';
import { panelProps, Tabs } from '../tabs.tsx';
import { AceModPicker } from './AceMod.tsx';
import { FleetPanel } from './FleetPanel.tsx';
import { ListDetail, lines } from '../ListDetail.tsx';
import { InstalledVehicle } from './RigView.tsx';
import { PaySelect } from './PaySelect.tsx';
import { RefitPanel } from './RefitPanel.tsx';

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

type View = 'mods' | 'refit' | 'vehicles';

const TITLES: Record<View, string> = {
  mods: 'Vehicle mods',
  refit: 'Fittings and guns',
  vehicles: 'Vehicles',
};

/** What each view says when there's no garage here. */
const AWAY: Record<View, string | null> = {
  mods: 'New mods are built at a garage.',
  refit: 'Fittings and guns are changed at a garage.',
  vehicles: null,
};

/**
 * The mods of the rig or a kept vehicle (CWN 3.9.4, and the house chassis and engine tiers): what's
 * on it and whether it's kept up (2.8.3), stripping one off, and, at a garage, building new ones
 * (2.8.2).
 */
function ModsView(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  pay: Payment;
  target: VehicleRef;
}) {
  const { ctx, world, play, pay, target } = props;
  const said = workProblem(world, target);
  const run = ({ does }: GarageRow) =>
    play((w, rng) =>
      does.kind === 'build'
        ? cueDone(buildMod(ctx, w, does.id, pay, rng, target), 'coin')
        : does.kind === 'strip'
          ? removeMod(ctx, w, does.id, rng, target)
          : stripAceMod(ctx, w, rng, target),
    );
  return (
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
            {row.does.problem && row.does.problem !== said && (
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
  );
}

/**
 * The garage's views: a vehicle's mods (ModsView), its fittings and mounted guns (RefitPanel), and
 * the kept vehicles and those for sale (FleetPanel).
 */
export function GaragePanel(props: { ctx: WastesContext; world: WastesWorld; play: Play }) {
  const { ctx, world, play } = props;
  const [pay, setPay] = useState<Payment>('scrap');
  const [picked, setPicked] = useState<VehicleRef>('rig');
  const [view, setView] = useState<View>('mods');
  const target = hasVehicle(world, picked) ? picked : 'rig';
  const garage = garageHere(ctx, world) !== null;
  const fleet = view === 'vehicles';
  const blocked = fleet ? null : garageReason(world, target);
  const openOn = (uid: string, on: View) => {
    setPicked(uid);
    setView(on);
  };
  const shared = { ctx, world, play, pay };
  return (
    <section
      class={`panel wastes-panel ${fleet ? 'rig-fleet' : 'rig-garage'}`}
      aria-label={TITLES[view]}
    >
      <h2 class="sr-only">{TITLES[view]}</h2>
      {!fleet && (
        <InstalledVehicle
          ctx={ctx}
          world={world}
          target={target}
          detail={roomLine(ctx, world, target)}
        />
      )}
      <div class="wastes-panel-head">
        <Tabs
          id="garage"
          label="Garage"
          fallback="select"
          selected={view}
          onSelect={setView}
          tabs={[
            { key: 'mods', label: 'Mods' },
            { key: 'refit', label: 'Fittings and guns' },
            { key: 'vehicles', label: `Vehicles · ${world.fleet.length}` },
          ]}
        />
        {!fleet && world.fleet.length > 0 && (
          <VehiclePick ctx={ctx} world={world} value={target} onChange={setPicked} />
        )}
        {view === 'mods' && (
          <span class="garage-parts">
            {world.stash.components} <span>special </span>components
          </span>
        )}
        {blocked || !garage ? (
          (blocked ?? AWAY[view]) && <span class="hint">{blocked ?? AWAY[view]}</span>
        ) : (
          <PaySelect
            label="Pay in"
            name="Pay the garage in"
            pays={['scrap', 'bullets', 'credits']}
            value={pay}
            onChange={setPay}
          />
        )}
      </div>
      <div class="garage-view" {...panelProps('garage', view)}>
        {view === 'mods' && <ModsView {...shared} target={target} />}
        {view === 'refit' && (
          <RefitPanel {...shared} target={target} said={refitProblem(ctx, world, target)} />
        )}
        {fleet && (
          <FleetPanel
            {...shared}
            onMods={(uid) => openOn(uid, 'mods')}
            onRefit={(uid) => openOn(uid, 'refit')}
          />
        )}
      </div>
    </section>
  );
}
