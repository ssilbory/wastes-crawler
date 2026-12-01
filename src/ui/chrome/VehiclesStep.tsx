import type { VehicleChoice } from '../../game/cwn/choices.ts';
import { fittingsOf, type VehicleStats } from '../../game/cwn/vehicles.ts';
import { Select, Step } from '../builder/Field.tsx';
import type { StepProps } from './common.ts';
import { chromeRules, cwn, dollars } from './data.ts';

const PAY = [
  { value: 'cash', label: 'From the $500' },
  { value: 'free', label: 'As the free item (up to $1,000)' },
  { value: 'budget', label: 'From the Ace Driver or Roamer budget' },
];

/** One line of a vehicle's numbers. */
export function vehicleLine(s: VehicleStats): string {
  return (
    `Speed ${s.speed} · AC ${s.ac} · Armor ${s.armor} · HP ${s.hp} · Trauma Target ${s.traumaTarget} · ` +
    `Crew ${s.crew} · Power ${s.powerUsed}/${s.power} · Mass ${s.massUsed}/${s.mass} · ` +
    `hardpoints ${s.hardpoints}`
  );
}

/** 1.7.5 and 1.6.2: vehicles bought at creation, with fittings (3.9.2) and mounted guns (3.9.3). */
export function VehiclesStep(props: StepProps) {
  const { choices, ev, set } = props;
  const { vehicles } = ev;
  const update = (i: number, patch: Partial<VehicleChoice>) =>
    set({ vehicles: choices.vehicles.map((v, j) => (j === i ? { ...v, ...patch } : v)) });
  return (
    <Step title="9. Vehicles" status={ev.steps.vehicles}>
      <p>
        The party's rig comes with the party. These are an operator's own wheels.
        {vehicles.budget > 0 &&
          ` Vehicle budget: ${dollars(vehicles.budgetSpent)} of ${dollars(vehicles.budget)}.`}
      </p>
      {choices.vehicles.map((v, i) => {
        const stats = vehicles.stats[i];
        return (
          <div key={i} class="choice">
            <Select
              label={`Vehicle ${i + 1}`}
              value={v.model}
              options={cwn.vehicles.map((m) => ({
                value: m.id,
                label: `${m.name} (${dollars(m.cost)}${m.restricted ? ' @' : ''})`,
              }))}
              onChange={(value) => {
                if (value === '') set({ vehicles: choices.vehicles.filter((_, j) => j !== i) });
                else update(i, { model: value, fittings: [], weapons: [] });
              }}
            />
            <Select
              label={`Vehicle ${i + 1} paid`}
              value={v.paidBy}
              options={PAY}
              onChange={(value) =>
                value !== '' && update(i, { paidBy: value as VehicleChoice['paidBy'] })
              }
            />
            {stats && (
              <>
                <p class="hint">
                  {vehicleLine(stats)} · {dollars(stats.cost)}
                </p>
                <details>
                  <summary>Fittings</summary>
                  {fittingsOf(cwn, chromeRules.vehicles).map((f) => {
                    const n = v.fittings.filter((x) => x === f.id).length;
                    return (
                      <div key={f.id} class="row-actions" title={f.text}>
                        <span>
                          {f.name} ({dollars(f.cost)}, Power {f.power}, Mass {f.mass})
                        </span>{' '}
                        <button
                          type="button"
                          aria-label={`Remove ${f.name} from vehicle ${i + 1}`}
                          disabled={n === 0}
                          onClick={() => {
                            const at = v.fittings.lastIndexOf(f.id);
                            update(i, { fittings: v.fittings.filter((_, j) => j !== at) });
                          }}
                        >
                          −
                        </button>{' '}
                        {n}{' '}
                        <button
                          type="button"
                          aria-label={`Add ${f.name} to vehicle ${i + 1}`}
                          onClick={() => update(i, { fittings: [...v.fittings, f.id] })}
                        >
                          +
                        </button>
                      </div>
                    );
                  })}
                </details>
                {Array.from({ length: stats.hardpoints }, (_, h) => (
                  <Select
                    key={h}
                    label={`Vehicle ${i + 1} hardpoint ${h + 1}`}
                    placeholder="Empty"
                    value={v.weapons[h] ?? ''}
                    options={cwn.weapons
                      .filter((w) => w.category !== 'melee' && w.cost !== null && !w.restricted)
                      .map((w) => ({ value: w.id, label: `${w.name} (${dollars(w.cost ?? 0)})` }))}
                    onChange={(value) => {
                      const weapons = [...v.weapons];
                      if (value === '') weapons.splice(h, 1);
                      else weapons[h] = value;
                      update(i, { weapons });
                    }}
                  />
                ))}
              </>
            )}
          </div>
        );
      })}
      <button
        type="button"
        onClick={() =>
          set({
            vehicles: [
              ...choices.vehicles,
              {
                model: 'motorcycle',
                fittings: [],
                weapons: [],
                paidBy: vehicles.budget > 0 ? 'budget' : 'free',
              },
            ],
          })
        }
      >
        Add a vehicle
      </button>
    </Step>
  );
}
