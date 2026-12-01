import { useState } from 'preact/hooks';
import type { Operator, SpiritDesign, WastesWorld } from '../../data/schemas/cwn/index.ts';
import { designProblem, dropDesign, saveDesign, summonOf } from '../../game/cwn/summoning.ts';
import { immediateCost, ritualCost } from '../../rules/cwn/summoning.ts';
import {
  callSpirit,
  dispelSpirit,
  ritualSummon,
  summonEffortLeft,
  summonEffortMax,
} from '../../game/cwn/wastes/spirits.ts';
import type { WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';
import { Select } from '../builder/Field.tsx';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** A new spirit design: its nature, form, and powers (CWN 6.2.3.1 steps 2 to 5, 6.2.8). */
function DesignBuilder(props: { ctx: WastesContext; o: Operator; play: Play }) {
  const { ctx, o, play } = props;
  const forms = ctx.data['spirit-forms'];
  const [name, setName] = useState('');
  const [form, setForm] = useState(forms[0]?.id ?? '');
  const [powers, setPowers] = useState<string[]>([]);
  const design: SpiritDesign = { id: `design-${o.designs.length + 1}-${name}`, name, form, powers };
  const problem = designProblem(ctx.data, ctx.rules, design);
  const toggle = (id: string) =>
    setPowers(powers.includes(id) ? powers.filter((p) => p !== id) : [...powers, id]);
  return (
    <details>
      <summary>New spirit design</summary>
      <label>
        Nature <input value={name} maxLength={40} onInput={(e) => setName(e.currentTarget.value)} />
      </label>
      <Select
        label="Form"
        value={form}
        options={forms.map((f) => ({ value: f.id, label: `${f.name} (level ${f.minLevel})` }))}
        onChange={setForm}
      />
      <fieldset class="spells">
        <legend>Powers ({powers.length})</legend>
        {ctx.rules.magic.spiritPowers.map((p) => {
          const power = ctx.data['spirit-powers'].find((x) => x.id === p.id);
          return (
            <label key={p.id} class="check" title={power?.text}>
              <input
                type="checkbox"
                checked={powers.includes(p.id)}
                onChange={() => toggle(p.id)}
              />
              {power?.name ?? p.id}
            </label>
          );
        })}
      </fieldset>
      <p class="hint">
        Ritual {ritualCost(powers.length, summonOf(o))} Effort · immediate{' '}
        {immediateCost(powers.length, summonOf(o), 0)} Effort
        {problem ? ` · ${problem}` : ''}
      </p>
      <button
        type="button"
        disabled={problem !== null}
        onClick={() =>
          play((w) => {
            const r = saveDesign(
              ctx.data,
              ctx.rules,
              w.crew.find((x) => x.id === o.id) as Operator,
              design,
            );
            if (!r.ok) return r.reason;
            w.crew = w.crew.map((x) => (x.id === o.id ? r.operator : x));
            return null;
          })
        }
      >
        Save design
      </button>
    </details>
  );
}

/** One summoner: Effort, spirits serving, and designs to summon (CWN 6.2). */
export function Summoner(props: {
  ctx: WastesContext;
  world: WastesWorld;
  o: Operator;
  play: Play;
}) {
  const { ctx, world, o, play } = props;
  const spirits = world.spirits.filter((s) => s.summoner === o.id);
  return (
    <div role="group" aria-label={`${o.name}'s spirits`}>
      <h3>
        {o.name}: Summoner Effort {summonEffortLeft(ctx, world, o)} of {summonEffortMax(ctx, o)}
      </h3>
      {spirits.map((s) => (
        <p key={s.id}>
          {s.design.name} spirit, {s.hp} HP, {s.called ? 'with the crew' : 'dismissed'}{' '}
          <button type="button" onClick={() => play((w) => callSpirit(w, s.id, !s.called))}>
            {s.called ? 'Dismiss' : 'Call'}
          </button>{' '}
          <button type="button" onClick={() => play((w) => dispelSpirit(w, s.id))}>
            Dispel
          </button>
        </p>
      ))}
      {o.designs.map((d) => (
        <p key={d.id}>
          {d.name} ({ctx.data['spirit-forms'].find((f) => f.id === d.form)?.name}
          {d.powers.length ? `; ${d.powers.join(', ')}` : ''}){' '}
          <button type="button" onClick={() => play((w) => ritualSummon(ctx, w, o.id, d.id))}>
            Ritual summon ({ritualCost(d.powers.length, summonOf(o))} Effort, 2 hours)
          </button>{' '}
          <button
            type="button"
            onClick={() =>
              play((w) => {
                w.crew = w.crew.map((x) => (x.id === o.id ? dropDesign(x, d.id) : x));
                return null;
              })
            }
          >
            Forget
          </button>
        </p>
      ))}
      <DesignBuilder ctx={ctx} o={o} play={play} />
    </div>
  );
}
