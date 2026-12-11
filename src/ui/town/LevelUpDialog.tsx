import { usePressHint } from '../hint.tsx';
import { useRef, useState } from 'preact/hooks';
import type { Character, Form } from '../../data/schemas/index.ts';
import { advance, levelPlan, type LevelPlan } from '../../game/character/advance.ts';
import { classOption } from '../../game/character/class-step.ts';
import type { FocusChoice } from '../../game/character/foci.ts';
import { characterSheet } from '../../game/character/derived.ts';
import { maxForms } from '../../game/character/forms.ts';
import { levelUpMember, trainMember } from '../../game/world/training.ts';
import {
  levelLoadout,
  spendPoints,
  type LevelLoadout,
  type SpendStep,
} from '../../game/character/training.ts';
import type { World } from '../../game/world/types.ts';
import { levelSummary } from '../../render/level-view.ts';
import { createRng } from '../../rules/rng.ts';
import { data } from '../builder/data.ts';
import { FormsEditor } from '../builder/FormsEditor.tsx';
import { useDialog } from '../dialog.ts';
import { cue } from '../sound.ts';
import {
  FociPicks,
  fociNeeds,
  MagicPicks,
  magicNeeds,
  magicPicks,
  PreparePicks,
} from './LevelPicks.tsx';
import { formArtOptions } from './FormsTraining.tsx';
import { SkillSpend } from './SkillSpend.tsx';
import type { Act } from './TownScreen.tsx';

type Screen = 'foci' | 'magic' | 'skills' | 'prepare' | 'forms';
const TITLES: Record<Screen, string> = {
  foci: 'Foci',
  magic: 'Spells and abilities',
  skills: 'Skills',
  prepare: 'Prepare spells',
  forms: 'New forms',
};

/** The level's picks before spell preparation and new forms. */
function screensFor(c: Character, plan: LevelPlan | null): Screen[] {
  if (!plan) return ['skills'];
  const picks = magicPicks(c, plan);
  return [
    ...(plan.focusPicks.length > 0 ? (['foci'] as const) : []),
    ...(picks.arts + picks.spells > 0 ? (['magic'] as const) : []),
    'skills',
  ];
}

/**
 * One level's screens, or only skills when no level is ready. Nothing changes until the last
 * screen's button, which takes the level and spends the planned points together.
 */
function LevelSteps(props: {
  character: Character;
  plan: LevelPlan | null;
  onCommit: (
    choices: Parameters<typeof levelUpMember>[3],
    spend: SpendStep[],
    loadout: LevelLoadout,
  ) => void;
  onCancel: () => void;
}) {
  const pressHint = usePressHint();
  const { character: c, plan } = props;
  const [at, setAt] = useState(0);
  const [foci, setFoci] = useState<FocusChoice[]>(plan?.focusPicks.map(() => ({ id: '' })) ?? []);
  const [arts, setArts] = useState<string[]>([]);
  const [spells, setSpells] = useState<string[]>([]);
  const [spend, setSpend] = useState<SpendStep[]>([]);
  const [preparation, setPreparation] = useState(c.spells.prepared);
  const [forms, setForms] = useState<Form[]>([]);
  const choices = { foci: foci.filter((f) => f.id !== ''), arts, spells };
  // The game's own check decides; a throwaway RNG leaves the real one untouched.
  const check = plan ? advance(data, c, choices, createRng('level-check')) : null;
  const base = check?.ok ? check.character : c;
  const spent = spendPoints(data, base, spend);
  const trained = spent.ok ? spent.character : base;
  const limit = characterSheet(trained, data).magic?.slots.spellsPrepared ?? 0;
  const kept = c.forms?.length ?? 0;
  const vacant = maxForms(data, trained) - kept;
  const canPrepare = plan !== null && limit > 0 && trained.spells.known.length > 0;
  const screens = screensFor(c, plan);
  if (canPrepare) screens.push('prepare');
  if (plan && vacant > 0) screens.push('forms');
  const screen = screens[at] as Screen;
  const prepared = preparation.filter((id) => trained.spells.known.includes(id));
  const preparationChoices = canPrepare ? { prepared } : {};
  const formOptions = formArtOptions(trained);
  const newForms = forms.map(({ feral, ...form }) => {
    const arts = form.arts.filter((id) => formOptions.some((art) => art.id === id));
    return { ...form, arts, ...(arts.includes('feral-prowess') ? { feral } : {}) };
  });
  const loadout = { ...preparationChoices, newForms };
  const preparedCheck = levelLoadout(data, trained, preparationChoices);
  const formsCheck = levelLoadout(data, trained, { newForms });
  const needs = !plan
    ? []
    : screen === 'foci'
      ? fociNeeds(c, foci)
      : screen === 'magic'
        ? magicNeeds(c, plan, arts, spells)
        : screen === 'prepare' && !preparedCheck.ok
          ? [preparedCheck.reason]
          : screen === 'forms' && !formsCheck.ok
            ? [formsCheck.reason]
            : check && !check.ok
              ? [check.reason]
              : screen === 'skills' && !spent.ok
                ? [spent.reason]
                : [];
  const last = at === screens.length - 1;
  return (
    <>
      <p class="hint">
        {plan
          ? `Level ${plan.classLevel} as ${classOption(data, plan.classId)?.name}: +${plan.skillPoints} skill points${plan.quickPoints > 0 ? ` and ${plan.quickPoints} Quick Learner point` : ''}.`
          : `No level is ready for ${c.name}; spend saved points.`}
      </p>
      {screens.length > 1 && (
        <ol class="level-steps" aria-label="Steps">
          {screens.map((s, i) => (
            <li key={s} aria-current={i === at ? 'step' : undefined}>
              {TITLES[s]}
            </li>
          ))}
        </ol>
      )}
      <section class="level-screen" aria-label={TITLES[screen]} {...pressHint}>
        <h3>{TITLES[screen]}</h3>
        {plan && screen === 'foci' && (
          <FociPicks character={c} plan={plan} foci={foci} onChange={setFoci} />
        )}
        {plan && screen === 'magic' && (
          <MagicPicks
            character={c}
            plan={plan}
            arts={arts}
            spells={spells}
            onArts={setArts}
            onSpells={setSpells}
          />
        )}
        {screen === 'skills' && <SkillSpend base={base} steps={spend} onChange={setSpend} />}
        {screen === 'prepare' && (
          <PreparePicks
            known={trained.spells.known}
            prepared={prepared}
            limit={limit}
            onChange={setPreparation}
          />
        )}
        {screen === 'forms' && (
          <FormsEditor
            forms={newForms}
            arts={formOptions}
            max={vacant}
            offset={kept}
            onChange={setForms}
          />
        )}
      </section>
      {needs.length > 0 && (
        <ul class="hint needed" aria-label="Still needed">
          {needs.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      <div class="level-nav">
        {at > 0 ? (
          <button type="button" class="secondary" onClick={() => setAt(at - 1)}>
            Back
          </button>
        ) : (
          <button type="button" class="secondary" onClick={props.onCancel}>
            Cancel
          </button>
        )}
        {!last ? (
          <button type="button" disabled={needs.length > 0} onClick={() => setAt(at + 1)}>
            Next
          </button>
        ) : (
          <button
            type="button"
            class="create"
            disabled={
              needs.length > 0 ||
              !spent.ok ||
              !preparedCheck.ok ||
              !formsCheck.ok ||
              (!plan && spend.length === 0)
            }
            onClick={() => props.onCommit(choices, spend, loadout)}
          >
            {plan ? 'Level up' : 'Spend points'}
          </button>
        )}
      </div>
    </>
  );
}

/** Leveling up as a popup, one level after another. */
export function LevelUpDialog(props: {
  world: World;
  memberId: string;
  act: Act;
  onClose: () => void;
}) {
  const box = useRef<HTMLElement>(null);
  const [summary, setSummary] = useState<string[] | null>(null);
  const [round, setRound] = useState(0);
  useDialog({ box, onEscape: props.onClose, trap: true });
  const m = props.world.members.find((x) => x.id === props.memberId);
  if (!m) return null;
  const c = m.character;
  const plan = levelPlan(data, c);
  const commit = (
    choices: Parameters<typeof levelUpMember>[3],
    spend: SpendStep[],
    loadout: LevelLoadout,
  ) => {
    const before = c;
    let done = false;
    props.act(() => {
      const r = plan
        ? cue(levelUpMember(props.world, data, m.id, choices, spend, loadout), 'level')
        : trainMember(props.world, data, m.id, (x) => spendPoints(data, x, spend));
      done = r.ok;
      return r;
    });
    if (!done) return;
    if (plan) setSummary(levelSummary(data, before, m.character));
    else props.onClose();
  };
  return (
    <div class="level-backdrop">
      <section
        ref={box}
        class="level-dialog panel"
        role="dialog"
        aria-modal="true"
        aria-label={`Level up ${c.name}`}
        tabIndex={-1}
      >
        <h2>{c.name}</h2>
        {summary ? (
          <section aria-label="Level up summary">
            <ul>
              {summary.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            <div class="level-nav">
              {plan && (
                <button
                  type="button"
                  onClick={() => {
                    setSummary(null);
                    setRound(round + 1);
                  }}
                >
                  Next level
                </button>
              )}
              <button type="button" class={plan ? 'secondary' : undefined} onClick={props.onClose}>
                Done
              </button>
            </div>
          </section>
        ) : (
          <LevelSteps
            key={`${round}-${c.xp}-${plan?.classLevel ?? 0}`}
            character={c}
            plan={plan}
            onCommit={commit}
            onCancel={props.onClose}
          />
        )}
      </section>
    </div>
  );
}
