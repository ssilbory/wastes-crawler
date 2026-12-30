import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { canFieldFix } from '../../game/cwn/wastes/repairs.ts';
import { fitOf, fitStats } from '../../game/cwn/wastes/chassis.ts';
import { fittingsOf, roomOf } from '../../game/cwn/vehicles.ts';
import { modsOf } from '../../game/cwn/vehicle-mods.ts';
import { modSlots } from '../../game/cwn/wastes/upkeep.ts';
import {
  rigDesign,
  rigStats,
  fittedMods,
  fittedTank,
  type WastesContext,
} from '../../game/cwn/wastes/world.ts';
import { aceIdle } from '../../render/garage-rows.ts';
import { offroadLine } from '../../render/pace-view.ts';
import { quartersLine } from '../../render/quarters-view.ts';
import { rigReason } from '../../render/split-view.ts';
import { lowFuelWarning } from '../../render/wastes-info.ts';
import { useMedia } from '../media.ts';
import { Pages } from '../Pages.tsx';
import { InstalledVehicle } from './RigView.tsx';
import './rig-forms.css';

/** The rig in full (Sam's call, phase 9c): its chassis, numbers, fittings, guns, mods, and fuel. */
export function RigSheet(props: { ctx: WastesContext; world: WastesWorld }) {
  const { ctx, world: w } = props;
  const narrow = useMedia('(width < 600px) and (orientation: portrait)');
  const picture = <InstalledVehicle ctx={ctx} world={w} />;
  const d = rigDesign(ctx, w);
  const s = rigStats(ctx, w);
  // The tank and the room as fitted: a mod out of upkeep still holds its fuel and takes its Mass.
  const tankDays = rigStats(ctx, w, fittedMods(w)).tankDays;
  const room = roomOf(fitStats(ctx, fitOf(ctx, w, 'rig')));
  const lacks = [quartersLine(ctx, w), offroadLine(ctx, w)].filter((l) => l !== null);
  const disabled = w.rig.hp === 0;
  const warning = w.over ? null : lowFuelWarning(ctx, w);
  const recovery = canFieldFix(ctx, w) ? 'make camp to fix it' : 'needs a Tool Rack or workshop';
  const chassis = ctx.data.vehicles.find((v) => v.id === d.model)?.name ?? d.model;
  const fitting = (id: string) => fittingsOf(ctx.data, ctx.rules.vehicles).find((f) => f.id === id);
  const gun = (id: string) => ctx.data.weapons.find((x) => x.id === id)?.name ?? id;
  const mod = (id: string) =>
    modsOf(ctx.data, ctx.rules.vehicles).find((m) => m.id === id)?.name ?? id;
  const row = (label: string, value: string) => (
    <>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </>
  );
  return (
    <section class="panel wastes-panel rig-sheet" aria-label="The rig">
      {!narrow && picture}
      <Pages label="Rig sheet">
        <h2>
          {ctx.rules.vehicles.rig.name}: {chassis}
        </h2>
        {narrow && picture}
        {rigReason(w) && <p class="hint">{rigReason(w)}</p>}
        {disabled && <p class="hud-warn">Rig disabled · {recovery}</p>}
        <dl class="rig-stats">
          {row('Speed', String(s.speed))}
          {row('AC', String(s.ac))}
          {row('Armor', String(s.armor))}
          {row('Trauma Target', String(s.traumaTarget))}
          {row(
            'Hurt by',
            s.immunity === 'none'
              ? 'anything'
              : s.immunity === 'heavy-only'
                ? 'heavy weapons only'
                : 'anti-tank weapons only',
          )}
          {row('Crew', String(s.crew))}
          {row('Power', `${room.power.used}/${room.power.has}`)}
          {row('Mass', `${room.mass.used}/${room.mass.has}`)}
          {row(
            'Fuel',
            `${w.rig.fuel.toFixed(1)}/${fittedTank(ctx, w)} in the tank (${tankDays} day${tankDays === 1 ? '' : 's'} of driving), ${w.rig.spare.toFixed(1)} in jerrycans`,
          )}
        </dl>
        {warning && <p class="hud-warn">{warning}</p>}
        {lacks.map((line) => (
          <p key={line} class="hint">
            {line}
          </p>
        ))}
        <h3>Fittings</h3>
        <ul>
          {d.fittings.length === 0 && <li>None</li>}
          {d.fittings.map((id, i) => (
            <li key={`${id}-${i}`} title={fitting(id)?.text}>
              {fitting(id)?.name ?? id}
            </li>
          ))}
        </ul>
        <h3>
          Guns ({room.guns.used} of {room.guns.has} mounts)
        </h3>
        <ul>
          {d.weapons.length === 0 && <li>None</li>}
          {d.weapons.map((id, i) => (
            <li key={`${id}-${i}`}>{gun(id)}</li>
          ))}
        </ul>
        <h3>Mods</h3>
        <ul>
          {fittedMods(w).length === 0 && (
            <li>None yet: build them at a garage, on the Garage tab.</li>
          )}
          {modSlots(w).map(({ id, factory, days }, i) => (
            <li key={`${id}-${i}`}>
              {mod(id)}
              {factory ? ' (factory-fitted, no upkeep)' : ''}
              {days ? ` (not working: ${days} days without upkeep)` : ''}
            </li>
          ))}
          {w.rig.ace && (
            <li>
              {mod(w.rig.ace.mod)} (
              {aceIdle(w, 'rig', w.rig.ace.driver) ?? 'an Ace Driver’s free mod, no upkeep'})
            </li>
          )}
        </ul>
      </Pages>
    </section>
  );
}
