import { WIRED_BUDGET } from '../../game/cwn/cyber.ts';
import { Select, Step } from '../builder/Field.tsx';
import type { StepProps } from './common.ts';
import { cwn, cyberRules, dollars } from './data.ts';

const TYPES = ['body', 'head', 'skin', 'limb', 'sensory', 'nerve', 'none'] as const;
const TYPE_NAMES = {
  body: 'Body',
  head: 'Head',
  skin: 'Skin',
  limb: 'Limb',
  sensory: 'Sensory',
  nerve: 'Nerve',
  none: 'Medical',
} as const;

/** 1.5.2 Wired: up to $200,000 of new cyber, installed free; chrome syndromes come with it (3.6.8.3). */
export function CyberStep(props: StepProps) {
  const { choices, ev, set } = props;
  const state = ev.cyber;
  if (!choices.edges.includes('wired')) {
    return (
      <Step title="5. Cyber" status={ev.steps.cyber}>
        <p>
          Only the Wired Edge starts with cyber. Everyone else gets chrome from street docs, who
          arrive with the settlements.
        </p>
      </Step>
    );
  }
  const count = (id: string) => choices.cyber.filter((c) => c === id).length;
  const remove = (id: string) => {
    const i = choices.cyber.lastIndexOf(id);
    set({ cyber: choices.cyber.filter((_, j) => j !== i) });
  };
  const repeatable = (id: string) =>
    cyberRules.systems.some((s) => s.id === id && s.repeatStrain !== undefined);
  return (
    <Step title="5. Cyber" status={ev.steps.cyber}>
      <p>
        {dollars(state?.cost ?? 0)} of {dollars(WIRED_BUDGET)} spent. System Strain{' '}
        {state ? `${state.strain} of ${state.strainMax}` : '—'}; Alienation{' '}
        {state ? `${state.alienation} of ${state.alienationMax}` : '—'}.
      </p>
      {TYPES.map((type) => (
        <details key={type}>
          <summary>{TYPE_NAMES[type]}</summary>
          <table class="shop">
            <tbody>
              {cwn.cyberware
                .filter((c) => c.type === type)
                .map((c) => (
                  <tr key={c.id} title={c.description}>
                    <td>{c.name}</td>
                    <td>{dollars(c.cost)}</td>
                    <td>Strain {c.strain}</td>
                    <td>{c.concealment}</td>
                    <td>
                      <button
                        type="button"
                        aria-label={`Remove ${c.name}`}
                        disabled={count(c.id) === 0}
                        onClick={() => remove(c.id)}
                      >
                        −
                      </button>{' '}
                      {count(c.id)}{' '}
                      <button
                        type="button"
                        aria-label={`Add ${c.name}`}
                        disabled={
                          (count(c.id) > 0 && !repeatable(c.id)) ||
                          (state?.cost ?? 0) + c.cost > WIRED_BUDGET
                        }
                        onClick={() => set({ cyber: [...choices.cyber, c.id] })}
                      >
                        +
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </details>
      ))}
      {choices.cyber.length > 0 && (
        <>
          <p class="hint">
            Chrome syndromes raise your Alienation maximum, each with a drawback you play out.
          </p>
          {Array.from({ length: choices.syndromes.length + 1 }, (_, n) => {
            const id = choices.syndromes[n];
            const syndrome = cwn['chrome-syndromes'].find((s) => s.id === id);
            return (
              <div key={n} class="choice">
                <Select
                  label={`Chrome syndrome ${n + 1}`}
                  placeholder="None"
                  value={id ?? ''}
                  options={cwn['chrome-syndromes'].map((s) => ({
                    value: s.id,
                    label: `${s.name}, ${s.summary} (+${s.maxBonus})`,
                  }))}
                  onChange={(v) => {
                    const list = [...choices.syndromes];
                    if (v === '') list.splice(n, 1);
                    else list[n] = v;
                    set({ syndromes: list });
                  }}
                />
                {syndrome && <p class="hint">{syndrome.effect}</p>}
              </div>
            );
          })}
        </>
      )}
    </Step>
  );
}
