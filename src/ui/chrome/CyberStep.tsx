import { WIRED_BUDGET } from '../../game/cwn/cyber.ts';
import { wiredCyberCost } from '../../game/cwn/evaluate.ts';
import { Select, Step } from '../builder/Field.tsx';
import type { StepProps } from './common.ts';
import { chromeRules, cwn, cyberRules, dollars } from './data.ts';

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
  const cost = wiredCyberCost(cwn, chromeRules, choices);
  return (
    <Step title="5. Cyber" status={ev.steps.cyber}>
      <p>
        {dollars(cost)} of {dollars(WIRED_BUDGET)} spent. System Strain{' '}
        {state ? `${state.strain} of ${state.strainMax}` : '—'}; Alienation{' '}
        {state ? `${state.alienation} of ${state.alienationMax}` : '—'}.
      </p>
      {TYPES.map((type) => (
        <details key={type}>
          <summary>{TYPE_NAMES[type]}</summary>
          {cyberRules.listedElsewhere
            .filter((l) => l.under === type)
            .map((l) => {
              const system = cwn.cyberware.find((c) => c.id === l.system);
              return (
                system && (
                  <p key={l.system} class="hint">
                    {`${system.name} is listed under ${TYPE_NAMES[system.type]}.`}
                  </p>
                )
              );
            })}
          <table class="shop">
            <tbody>
              {cwn.cyberware
                .filter((c) => c.type === type)
                .map((c) => {
                  const effect = cyberRules.systems.find((system) => system.id === c.id);
                  const req = effect?.requires;
                  const requiredIds =
                    req?.type === undefined && req?.score === undefined ? req?.anyOf : undefined;
                  const missing =
                    requiredIds && !requiredIds.some((id) => choices.cyber.includes(id));
                  const price = wiredCyberCost(cwn, chromeRules, choices, c.cost) - cost;
                  const overBudget = cost + price > WIRED_BUDGET;
                  return (
                    <tr key={c.id} title={c.description}>
                      <td>
                        {c.name}
                        {requiredIds && (
                          <div class="hint">
                            Requires{' '}
                            {requiredIds
                              .map((id) => cwn.cyberware.find((system) => system.id === id)?.name)
                              .join(' or ')}
                            .
                          </div>
                        )}
                      </td>
                      <td>{dollars(price)}</td>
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
                            (count(c.id) > 0 && effect?.repeatStrain === undefined) ||
                            missing ||
                            overBudget
                          }
                          title={
                            overBudget
                              ? `Only ${dollars(WIRED_BUDGET - cost)} left in the Wired budget`
                              : undefined
                          }
                          onClick={() => set({ cyber: [...choices.cyber, c.id] })}
                        >
                          +
                        </button>
                      </td>
                    </tr>
                  );
                })}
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
