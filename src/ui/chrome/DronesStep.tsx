import type { DroneChoice } from '../../game/cwn/choices.ts';
import { droneSheet, pilotInputFor } from '../../game/cwn/sheet.ts';
import { fitsHardpoint, weaponSize } from '../../rules/cwn/drones.ts';
import { Select, Step } from '../builder/Field.tsx';
import type { StepProps } from './common.ts';
import { cwn, dollars, signed } from './data.ts';

const PAY = [
  { value: 'cash', label: 'From the $500' },
  { value: 'free', label: 'As the free item (up to $1,000)' },
  { value: 'budget', label: 'From the Drone Pilot budget' },
];

/** 1.7.5 and 1.6.2: drones bought at creation, with fittings (3.8.3) and mounted guns (3.8.1). */
export function DronesStep(props: StepProps) {
  const { choices, ev, set } = props;
  const { drones } = ev;
  const update = (i: number, patch: Partial<DroneChoice>) =>
    set({ drones: choices.drones.map((d, j) => (j === i ? { ...d, ...patch } : d)) });
  const pilot =
    ev.modifiers && ev.numbers
      ? pilotInputFor({
          skills: ev.skills,
          attackBonus: ev.numbers.attackBonus,
          modifiers: ev.modifiers,
          cyberIds: choices.cyber,
        })
      : null;
  return (
    <Step title="8. Drones" status={ev.steps.drones}>
      <p>
        Every drone comes with a control board. Flying one takes at least Drive-0.
        {drones.budget > 0 &&
          ` Drone Pilot budget: ${dollars(drones.budgetSpent)} of ${dollars(drones.budget)}.`}
      </p>
      {choices.drones.map((d, i) => {
        const stats = drones.stats[i];
        const model = cwn.drones.find((m) => m.id === d.model);
        const fly = stats && pilot ? droneSheet(stats, pilot) : null;
        return (
          <div key={i} class="choice">
            <Select
              label={`Drone ${i + 1}`}
              value={d.model}
              options={cwn.drones.map((m) => ({
                value: m.id,
                label: `${m.name} (${dollars(m.cost)})`,
              }))}
              onChange={(v) => {
                if (v === '') set({ drones: choices.drones.filter((_, j) => j !== i) });
                else update(i, { model: v, fittings: [], weapons: [] });
              }}
            />
            <Select
              label={`Drone ${i + 1} paid`}
              value={d.paidBy}
              options={PAY}
              onChange={(v) => v !== '' && update(i, { paidBy: v as DroneChoice['paidBy'] })}
            />
            {stats && model && (
              <>
                <p class="hint">
                  AC {stats.ac} · HP {stats.hp} · Trauma Target {stats.traumaTarget} · Move{' '}
                  {stats.move?.meters}m {stats.move?.mode} · Enc{' '}
                  {stats.encumbrance ?? 'not portable'} · battery {stats.batteryHours}h · fittings{' '}
                  {stats.fittingsUsed}/{stats.fittingsMax} · {dollars(stats.cost)}
                  {fly?.pilotedAttack != null && ` · piloted attack ${signed(fly.pilotedAttack)}`}
                  {fly?.autonomousAttack != null &&
                    ` · autonomous attack ${signed(fly.autonomousAttack)}`}
                </p>
                {model.fittings > 0 && (
                  <details>
                    <summary>Fittings</summary>
                    {cwn['drone-fittings'].map((f) => {
                      const n = d.fittings.filter((x) => x === f.id).length;
                      return (
                        <div key={f.id} class="row-actions" title={f.text}>
                          <span>
                            {f.name} (+{f.costPercent}%)
                          </span>{' '}
                          <button
                            type="button"
                            aria-label={`Remove ${f.name} from drone ${i + 1}`}
                            disabled={n === 0}
                            onClick={() => {
                              const at = d.fittings.lastIndexOf(f.id);
                              update(i, { fittings: d.fittings.filter((_, j) => j !== at) });
                            }}
                          >
                            −
                          </button>{' '}
                          {n}{' '}
                          <button
                            type="button"
                            aria-label={`Add ${f.name} to drone ${i + 1}`}
                            onClick={() => update(i, { fittings: [...d.fittings, f.id] })}
                          >
                            +
                          </button>
                        </div>
                      );
                    })}
                  </details>
                )}
                {Array.from({ length: stats.hardpoints }, (_, h) => (
                  <Select
                    key={h}
                    label={`Drone ${i + 1} hardpoint ${h + 1} (${stats.hardpointSize}-sized)`}
                    placeholder="Empty"
                    value={d.weapons[h] ?? ''}
                    options={cwn.weapons
                      .filter(
                        (w) =>
                          w.category !== 'melee' &&
                          w.cost !== null &&
                          !w.restricted &&
                          fitsHardpoint(weaponSize(w.category, w.encumbrance), stats.hardpointSize),
                      )
                      .map((w) => ({ value: w.id, label: `${w.name} (${dollars(w.cost ?? 0)})` }))}
                    onChange={(v) => {
                      const weapons = [...d.weapons];
                      if (v === '') weapons.splice(h, 1);
                      else weapons[h] = v;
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
            drones: [
              ...choices.drones,
              {
                model: 'mouse',
                fittings: [],
                weapons: [],
                paidBy: drones.budget > 0 ? 'budget' : 'cash',
              },
            ],
          })
        }
      >
        Add a drone
      </button>
    </Step>
  );
}
