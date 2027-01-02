import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { Character, Form } from '../../data/schemas/index.ts';
import { advance, type LevelPlan } from '../../game/character/advance.ts';
import { classOption } from '../../game/character/class-step.ts';
import type { FocusChoice } from '../../game/character/foci.ts';
import { characterSheet } from '../../game/character/derived.ts';
import { maxForms } from '../../game/character/forms.ts';
import type { levelUpMember } from '../../game/world/training.ts';
import {
  levelLoadout,
  spendPoints,
  type LevelLoadout,
  type SpendStep,
} from '../../game/character/training.ts';
import { pointsText } from '../../render/town-view.ts';
import { createRng } from '../../rules/rng.ts';
import { data } from '../builder/data.ts';
import { FormsEditor } from '../builder/FormsEditor.tsx';
import { usePressHint } from '../hint.tsx';
import { Pages } from '../Pages.tsx';
import { Popup } from '../Popup.tsx';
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
import './level-up.css';

type Screen = 'foci' | 'magic' | 'skills' | 'prepare' | 'forms';
const TITLES: Record<Screen, string> = {
  foci: 'Foci',
  magic: 'Spells and abilities',
  skills: 'Skills',
  prepare: 'Prepare spells',
  forms: 'New forms',
};

/** What each step's button says it leads to. */
const LEADS: Record<Screen, string> = {
  foci: 'foci',
  magic: 'spells and abilities',
  skills: 'skills',
  prepare: 'preparing spells',
  forms: 'new forms',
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
export function LevelSteps(props: {
  character: Character;
  plan: LevelPlan | null;
  onCommit: (
    choices: Parameters<typeof levelUpMember>[3],
    spend: SpendStep[],
    loadout: LevelLoadout,
  ) => void;
  /** A step was turned to, so the focus goes to its top. */
  onTurn: () => void;
  onClose: () => void;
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
  const turnTo = (next: number) => {
    setAt(next);
    props.onTurn();
  };
  const next = screens[at + 1];
  const foot = (
    <>
      {at > 0 ? (
        <button type="button" class="secondary" onClick={() => turnTo(at - 1)}>
          Back
        </button>
      ) : (
        <button type="button" class="secondary" onClick={props.onClose}>
          Cancel
        </button>
      )}
      <div class="level-left">
        {screen === 'skills' && <p aria-live="polite">Points left: {pointsText(trained)}</p>}
        {needs.length > 0 && (
          <ul class="needed" aria-label="Still needed">
            {needs.map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        )}
      </div>
      {next ? (
        <button type="button" disabled={needs.length > 0} onClick={() => turnTo(at + 1)}>
          On to {LEADS[next]}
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
    </>
  );
  return (
    <LevelPopup character={c} onClose={props.onClose} footer={foot}>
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
        <Pages label={TITLES[screen]} of={screen} follow>
          <h3>{TITLES[screen]}</h3>
          <p class="hint">
            {plan
              ? `Level ${plan.classLevel} as ${classOption(data, plan.classId)?.name}: +${plan.skillPoints} skill points${plan.quickPoints > 0 ? ` and ${plan.quickPoints} Quick Learner point` : ''}.`
              : `No level is ready for ${c.name}; spend saved points.`}
          </p>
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
        </Pages>
      </section>
    </LevelPopup>
  );
}

/** The popup around a step or the summary: a stray press on the dim would lose the picks. */
export function LevelPopup(props: {
  character: Character;
  onClose: () => void;
  footer: ComponentChildren;
  children: ComponentChildren;
}) {
  const { name } = props.character;
  return (
    <Popup
      size="screen"
      class="level-up"
      label={`Level up ${name}`}
      title={name}
      dimCloses={false}
      onClose={props.onClose}
      footer={props.footer}
    >
      {props.children}
    </Popup>
  );
}
