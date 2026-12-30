import type { Operator } from '../../data/schemas/cwn/index.ts';
import {
  checkBuild,
  checkRig,
  isStockDesign,
  rigBudget,
} from '../../game/cwn/wastes/rig-design.ts';
import type { RigDesign, WastesContext } from '../../game/cwn/wastes/world.ts';
import { modsOf } from '../../game/cwn/vehicle-mods.ts';
import { fittingsOf, mountable, vehicleStats } from '../../game/cwn/vehicles.ts';
import { Select } from '../builder/Field.tsx';
import { dollars } from './data.ts';
import { vehicleLine } from './VehiclesStep.tsx';
import { RigView } from './RigView.tsx';
import './rig-forms.css';

/**
 * Building the rig for a new game (Sam's calls, phase 9c): a ground chassis, its fittings (3.9.2)
 * and mounted guns (3.9.3), on the rig budget plus what the crew chips in. With no crew given, it
 * builds with no budget (a road skirmish's rig, or a foe vehicle).
 */
export function RigDesigner(props: {
  ctx: WastesContext;
  /** The crew paying past the budget; none, for no budget. */
  crew?: readonly Operator[];
  design: RigDesign;
  previewMods?: readonly string[];
  onChange: (d: RigDesign) => void;
  legend?: string;
  /** The chassis to pick from: the rig's, unless given. */
  models?: readonly string[];
  /** Offer the stock rig to start from (not for foe vehicles). */
  stock?: boolean;
  /** Build with no budget even with a crew; they pay nothing. */
  unlimited?: boolean;
  /** Offers the player the unlimited budget (Sam's call, 2026-12-09). */
  onUnlimited?: (on: boolean) => void;
  /** The stock rig comes with its factory mods (2.8.4); a built one has none. */
  factory?: boolean;
}) {
  const { ctx, design, crew } = props;
  const rules = ctx.rules.vehicles;
  const models = props.models ?? rules.rigBudget.models;
  const check = crew
    ? checkRig(ctx, design, crew, props.unlimited)
    : { ...checkBuild(ctx, design, models), chipIn: 0 };
  const factory = props.factory && isStockDesign(ctx, design) ? ctx.rules.vehicles.rig.mods : [];
  // Mods cost nothing here, so only the numbers change.
  const s =
    factory.length > 0
      ? vehicleStats(ctx.data, ctx.rules.vehicles, { ...design, mods: factory })
      : check.stats;
  const set = (patch: Partial<RigDesign>) => props.onChange({ ...design, ...patch });
  const stock = rules.rig;
  return (
    <fieldset class="rig-designer">
      <legend>{props.legend ?? 'The rig'}</legend>
      {props.stock !== false && (
        <div class="actions">
          <button
            type="button"
            onClick={() =>
              props.onChange({
                model: stock.model,
                fittings: [...stock.fittings],
                weapons: [...stock.weapons],
              })
            }
          >
            The stock rig
          </button>
        </div>
      )}
      <Select
        label="Chassis"
        value={design.model}
        options={models.map((id) => {
          const v = ctx.data.vehicles.find((x) => x.id === id);
          return { value: id, label: `${v?.name ?? id} (${dollars(v?.cost ?? 0)})` };
        })}
        onChange={(model) => model !== '' && set({ model, fittings: [], weapons: [] })}
      />
      {props.previewMods && (
        <RigView
          name={s.name}
          preview
          look={{
            model: design.model,
            fittings: design.fittings,
            mods: props.previewMods,
            hp: s.hp,
            maxHp: s.hp,
          }}
        />
      )}
      <p class="hint">
        {vehicleLine(s)} ·{' '}
        {crew && !props.unlimited
          ? `${dollars(s.cost)} of the ${dollars(rules.rigBudget.dollars)} budget${check.chipIn > 0 ? `, and ${dollars(check.chipIn)} from the crew's own cash` : ''} (the crew has ${dollars(rigBudget(ctx, crew) - rules.rigBudget.dollars)}).`
          : `${dollars(s.cost)}, with no budget to keep to.`}
      </p>
      {props.onUnlimited && (
        <label class="check">
          <input
            type="checkbox"
            checked={props.unlimited === true}
            onChange={(e) => props.onUnlimited?.((e.target as HTMLInputElement).checked)}
          />
          Unlimited rig budget: build at any price, any rig the chassis can carry, and the crew
          keeps its cash.
        </label>
      )}
      {factory.length > 0 && (
        <p class="hint">
          Factory-fitted, with no upkeep:{' '}
          {factory
            .map((id) => modsOf(ctx.data, ctx.rules.vehicles).find((m) => m.id === id)?.name ?? id)
            .join(', ')}
          . A rig built another way has none.
        </p>
      )}
      {check.problem && (
        <p class="error" role="alert">
          {check.problem}
        </p>
      )}
      <details>
        <summary>
          Fittings:{' '}
          {design.fittings.length === 0
            ? 'none'
            : design.fittings
                .map((id) => fittingsOf(ctx.data, rules).find((f) => f.id === id)?.name ?? id)
                .join(', ')}{' '}
          (change)
        </summary>
        {fittingsOf(ctx.data, rules).map((f) => {
          const n = design.fittings.filter((x) => x === f.id).length;
          return (
            <div key={f.id} class="rig-fitting" title={f.text}>
              <span>
                {f.name} ({dollars(f.cost)}, Power {f.power}, Mass {f.mass})
              </span>
              <button
                type="button"
                aria-label={`Remove ${f.name}`}
                disabled={n === 0}
                onClick={() => {
                  const at = design.fittings.lastIndexOf(f.id);
                  set({ fittings: design.fittings.filter((_, j) => j !== at) });
                }}
              >
                −
              </button>
              <span class="rig-count">{n}</span>
              <button
                type="button"
                aria-label={`Add ${f.name}`}
                onClick={() => set({ fittings: [...design.fittings, f.id] })}
              >
                +
              </button>
            </div>
          );
        })}
      </details>
      {Array.from({ length: s.hardpoints }, (_, h) => (
        <Select
          key={h}
          label={`Gun mount ${h + 1}`}
          placeholder="Empty"
          value={design.weapons[h] ?? ''}
          options={ctx.data.weapons
            .filter((w) => mountable(ctx.data, rules, w.id) || w.id === design.weapons[h])
            .map((w) => ({ value: w.id, label: `${w.name} (${dollars(w.cost ?? 0)})` }))}
          onChange={(value) => {
            const weapons = [...design.weapons];
            if (value === '') weapons.splice(h, 1);
            else weapons[h] = value;
            set({ weapons });
          }}
        />
      ))}
    </fieldset>
  );
}
