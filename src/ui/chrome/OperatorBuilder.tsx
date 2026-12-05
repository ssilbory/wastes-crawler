import { usePressHint } from '../hint.tsx';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Operator } from '../../data/schemas/cwn/index.ts';
import {
  emptyOperatorChoices,
  OPERATOR_STEPS,
  type OperatorChoices,
  type OperatorStep,
} from '../../game/cwn/choices.ts';
import { evaluateOperator, startingCyber } from '../../game/cwn/evaluate.ts';
import { createOperator } from '../../game/cwn/finalize.ts';
import { operatorId } from '../../game/cwn/roster.ts';
import { droneSheet, pilotInputFor } from '../../game/cwn/sheet.ts';
import { freshRng } from '../builder/data.ts';
import type { StepProps } from './common.ts';
import { CyberStep } from './CyberStep.tsx';
import { ProgramsStep } from './ProgramsStep.tsx';
import { DronesStep } from './DronesStep.tsx';
import { VehiclesStep } from './VehiclesStep.tsx';
import { chromeRules, cwn } from './data.ts';
import { FreeSkillStep, GearStep, IdentityStep } from './EndSteps.tsx';
import { ChromeTabs } from './ChromeTabs.tsx';
import { OperatorSheet } from './OperatorSheet.tsx';
import { AttributesStep, BackgroundStep } from './OriginSteps.tsx';
import { EdgesStep, FociStep } from './PickSteps.tsx';

const NAMES: Record<OperatorStep, string> = {
  attributes: 'Attributes',
  background: 'Background',
  edges: 'Edges',
  foci: 'Foci',
  cyber: 'Cyber',
  programs: 'Programs',
  'free-skill': 'Free skill',
  gear: 'Gear',
  drones: 'Drones',
  vehicles: 'Vehicles',
  identity: 'Name and goal',
};
const MARK = { ok: ' ✓', error: ' !', incomplete: '' } as const;

/**
 * The skill-pick key prefixes a change makes stale: a new background clears its picks, and a
 * changed Edge or focus slot clears that slot's (Voice of the People's grant goes with the Edges).
 */
function stalePrefixes(before: OperatorChoices, patch: Partial<OperatorChoices>): string[] {
  const out: string[] = [];
  const bg = patch.background;
  if (
    bg !== undefined &&
    (bg?.id !== before.background?.id || bg?.mode !== before.background?.mode)
  ) {
    out.push('bg-');
  }
  const slots = (key: 'edges' | 'foci', prefix: string) => {
    const next = patch[key];
    if (next === undefined) return;
    const len = Math.max(next.length, before[key].length);
    for (let i = 0; i < len; i++) if (next[i] !== before[key][i]) out.push(`${prefix}-${i}-`);
  };
  slots('edges', 'edge');
  slots('foci', 'focus');
  if (patch.edges !== undefined && out.some((p) => p.startsWith('edge-'))) out.push('grant-');
  return out;
}

/** Makes a new operator, step by step, with a live sheet beside the steps. */
export function OperatorBuilder(props: {
  taken: readonly string[];
  onSave: (operator: Operator) => boolean;
  onCancel: () => void;
  inCampaign?: boolean;
}) {
  const pressHint = usePressHint();
  const rng = useRef(freshRng());
  const [choices, setChoices] = useState<OperatorChoices>(emptyOperatorChoices);
  const [at, setAt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const wizard = useRef<HTMLDivElement>(null);
  const pages = useRef<HTMLDivElement>(null);
  useEffect(() => {
    pages.current?.scrollTo(0, 0);
    wizard.current?.scrollTo(0, 0);
  }, [at]);
  const ev = useMemo(() => evaluateOperator(cwn, chromeRules, choices), [choices]);

  const set = (patch: Partial<OperatorChoices>) =>
    setChoices((c) => {
      const stale = stalePrefixes(c, patch);
      const skillPicks = Object.fromEntries(
        Object.entries(c.skillPicks).filter(([k]) => !stale.some((p) => k.startsWith(p))),
      );
      return { ...c, ...patch, skillPicks };
    });
  const pick = (key: string, skill: string | null) =>
    setChoices((c) => {
      const rest = Object.fromEntries(Object.entries(c.skillPicks).filter(([k]) => k !== key));
      return { ...c, skillPicks: skill === null ? rest : { ...rest, [key]: skill } };
    });
  const step: StepProps = { choices, ev, set, pick };
  const pagesFor: Record<OperatorStep, () => preact.JSX.Element> = {
    attributes: () => <AttributesStep {...step} rng={rng.current} />,
    background: () => <BackgroundStep {...step} rng={rng.current} />,
    edges: () => <EdgesStep {...step} />,
    foci: () => <FociStep {...step} />,
    cyber: () => <CyberStep {...step} />,
    programs: () => <ProgramsStep {...step} />,
    'free-skill': () => <FreeSkillStep {...step} />,
    gear: () => <GearStep {...step} />,
    drones: () => <DronesStep {...step} />,
    vehicles: () => <VehiclesStep {...step} />,
    identity: () => <IdentityStep {...step} />,
  };
  const current = OPERATOR_STEPS[at] as OperatorStep;
  const left = OPERATOR_STEPS.filter((s) => ev.steps[s].state !== 'ok').map((s) => NAMES[s]);
  const con = ev.modifiers?.con ?? 0;
  const tough = choices.edges.includes('hard-to-kill') ? 2 : 0;

  const create = () => {
    const made = createOperator(
      cwn,
      chromeRules,
      choices,
      operatorId(choices.name, props.taken),
      rng.current,
    );
    if ('error' in made) return setError(made.error);
    if (!props.onSave(made.operator))
      setError('Browser storage is unavailable, so nothing was saved.');
  };

  return (
    <div class="builder wizard chrome-builder" ref={wizard} {...pressHint}>
      <div>
        {!props.inCampaign && <ChromeTabs current="creation" />}
        <nav class="step-nav" aria-label="Operator steps">
          <ol>
            {OPERATOR_STEPS.map((s, i) => (
              <li key={s}>
                <button
                  type="button"
                  class={`step-link step-link-${ev.steps[s].state}`}
                  aria-current={i === at ? 'step' : undefined}
                  onClick={() => setAt(i)}
                >
                  <span class="step-num">{i + 1}</span> {NAMES[s]}
                  {MARK[ev.steps[s].state]}
                </button>
              </li>
            ))}
          </ol>
        </nav>
      </div>
      <div class="wizard-body">
        <div class="wizard-pages" ref={pages}>
          {pagesFor[current]()}
        </div>
        <OperatorSheet
          view={{
            name: choices.name,
            magic: choices.magic,
            background: choices.background?.id ?? null,
            scores: ev.scores,
            modifiers: ev.modifiers,
            skills: ev.skills,
            edges: choices.edges,
            foci: ev.foci,
            hp: ev.modifiers
              ? `1d6${con + tough !== 0 ? (con + tough > 0 ? '+' : '') + (con + tough) : ''} (at least 1)`
              : '1d6',
            numbers: ev.numbers,
            worn: ev.worn,
            inventory: ev.inventory,
            cash: ev.cash,
            cyberIds: startingCyber(choices),
            syndromes: choices.syndromes,
            programs: choices.programs,
            spells: choices.spells,
            arts: choices.arts,
            cyber: ev.cyber,
            alienation: null,
            vehicles: ev.vehicles.stats.map((stats) => ({ stats })),
            drones:
              ev.modifiers && ev.numbers
                ? ev.drones.stats.map((s) =>
                    droneSheet(
                      s,
                      pilotInputFor({
                        skills: ev.skills,
                        attackBonus: ev.numbers?.attackBonus ?? 0,
                        modifiers: ev.modifiers ?? {
                          str: 0,
                          dex: 0,
                          con: 0,
                          int: 0,
                          wis: 0,
                          cha: 0,
                        },
                        cyberIds: choices.cyber,
                      }),
                    ),
                  )
                : [],
          }}
        />
      </div>
      <div class="wizard-footer">
        <button type="button" onClick={props.onCancel}>
          Cancel
        </button>
        <button type="button" disabled={at === 0} onClick={() => setAt(at - 1)}>
          ◂ Back
        </button>
        {at < OPERATOR_STEPS.length - 1 && (
          <button type="button" onClick={() => setAt(at + 1)}>
            Next: {NAMES[OPERATOR_STEPS[at + 1] as OperatorStep]} ▸
          </button>
        )}
        <p class="hint">{left.length > 0 ? `Still to do: ${left.join(', ')}.` : 'Ready.'}</p>
        {error && (
          <p class="error" role="alert">
            {error}
          </p>
        )}
        <button type="button" class="create" disabled={!ev.complete} onClick={create}>
          Create operator
        </button>
      </div>
    </div>
  );
}
