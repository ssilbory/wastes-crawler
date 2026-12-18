import { useState } from 'preact/hooks';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { preparedLimitOf } from '../../game/cwn/magic.ts';
import {
  castHealInjury,
  castMendMachine,
  effortCap,
  effortLeft,
  prepare,
} from '../../game/cwn/wastes/magic.ts';
import { everyPatient } from '../../game/cwn/wastes/patients.ts';
import { rigStats, type WastesContext } from '../../game/cwn/wastes/world.ts';
import { rigReason } from '../../render/split-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { Select } from '../builder/Field.tsx';
import { SpellPicks } from './SpellPicks.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** One mage: Effort, prepared spells, and Heal Injury between fights (CWN 6.1.1, 6.1.3). */
export function Mage(props: { ctx: WastesContext; world: WastesWorld; o: Operator; play: Play }) {
  const { ctx, world, o, play } = props;
  const [picked, setPicked] = useState<string[]>(o.prepared);
  const patients = everyPatient(ctx, world);
  const [patient, setPatient] = useState(patients[0]?.id ?? '');
  const left = effortLeft(ctx, world, o);
  const max = effortCap(ctx, world, o);
  const known = ctx.data.spells.filter((s) => o.spells.includes(s.id));
  return (
    <div role="group" aria-label={`${o.name}'s spells`}>
      <h4>
        Effort {left} of {max}
      </h4>
      <SpellPicks
        label="Prepared"
        spells={known}
        picked={picked}
        max={preparedLimitOf(o)}
        onChange={setPicked}
      />
      <div class="actions">
        <button
          type="button"
          disabled={left < max}
          onClick={() => play((w) => prepare(ctx, w, o.id, picked))}
        >
          Prepare these
        </button>
      </div>
      {left < max && <p class="hint">Prepared spells change when no Effort is committed.</p>}
      {o.prepared.includes('mend-machine') && (
        <div class="actions">
          <button
            type="button"
            disabled={rigReason(world) !== null}
            onClick={() =>
              play((w, rng) => castMendMachine(ctx, w, rng, o.id, rigStats(ctx, w).hp))
            }
          >
            Cast Mend Machine on the rig (Effort for the day)
          </button>
          {rigReason(world) && <span class="hint">{rigReason(world)}</span>}
        </div>
      )}
      {o.prepared.includes('heal-injury') && (
        <>
          <Select
            label="Heal Injury on"
            value={patient}
            options={patients.map((x) => ({
              value: x.id,
              label: `${x.name} (${x.hp}/${x.maxHp})`,
            }))}
            onChange={setPatient}
          />
          <div class="actions">
            <button
              type="button"
              onClick={() => play((w, rng) => castHealInjury(ctx, w, rng, o.id, patient))}
            >
              Cast Heal Injury (Effort for the day)
            </button>
          </div>
        </>
      )}
    </div>
  );
}
