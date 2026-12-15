import type { Attribute } from '../../data/schemas/index.ts';
import { BASE_EDGES } from '../../game/cwn/edges-foci.ts';
import { CWN_ATTRIBUTES } from '../../rules/cwn/creation.ts';
import { Select, Step } from '../builder/Field.tsx';
import type { StepProps } from './common.ts';
import { attributeHelp, ATTRIBUTE_NAMES, chromeRules, cwn, edgeName, focusName } from './data.ts';
import { isMage, learnableSpells } from '../../game/cwn/magic.ts';
import { SpellPicks } from './SpellPicks.tsx';
import { ArtPicks } from './ArtPicks.tsx';
import { buyableArts, cyberPenaltyOf, isGraced } from '../../game/cwn/graced.ts';
import { startingCyber } from '../../game/cwn/evaluate.ts';
import { artPointsEarned } from '../../rules/cwn/graced.ts';
import { SkillPicks } from './SkillPicks.tsx';

const attributes = (skipCon: boolean) =>
  CWN_ATTRIBUTES.filter((a) => !skipCon || a !== 'con').map((a) => ({
    value: a,
    hint: attributeHelp[a],
    label: ATTRIBUTE_NAMES[a],
  }));

/** Replaces the nth pick in a list, or cuts the list there when cleared. */
function setAt(list: readonly string[], n: number, value: string): string[] {
  const out = [...list];
  if (value === '') out.splice(n);
  else out[n] = value;
  return out;
}

/** 1.5.0: two Edges, or three under the Underdog Rule. Magic Edges need magic switched on. */
export function EdgesStep(props: StepProps) {
  const { choices, ev, set } = props;
  const slots = BASE_EDGES + (ev.underdogAllowed || choices.edges.length > BASE_EDGES ? 1 : 0);
  const options = cwn.edges
    .filter((e) => choices.magic || !e.magic)
    .map((e) => ({ value: e.id, label: e.name, hint: e.text }));
  return (
    <Step title="3. Edges" status={ev.steps.edges}>
      {ev.underdogAllowed && (
        <p class="hint">
          Your modifiers sum to -1 or less, so the Underdog Rule allows a third Edge (but then no
          Prodigy, and no attribute boosts when you level up).
        </p>
      )}
      {Array.from({ length: slots }, (_, n) => {
        const id = choices.edges[n];
        const edge = cwn.edges.find((e) => e.id === id);
        return (
          <div key={n} class="choice">
            <Select
              label={n < BASE_EDGES ? `Edge ${n + 1}` : 'Underdog Edge'}
              value={id ?? ''}
              options={options}
              onChange={(v) => {
                const edges = setAt(choices.edges, n, v);
                // Starting spells go with the Spellcaster Edge (6.1.0), arts with Graced (6.3.1).
                set({
                  edges,
                  ...(isMage({ edges }) ? {} : { spells: [] }),
                  ...(isGraced({ edges }) ? {} : { arts: [], artSkill: null }),
                });
              }}
            />
            {edge && <p class="hint">{edge.text}</p>}
          </div>
        );
      })}
      {isMage(choices) && (
        <SpellPicks
          label="Spellcaster: starting spells"
          spells={learnableSpells(cwn, chromeRules)}
          picked={choices.spells}
          max={chromeRules.magic.startingSpells}
          onChange={(spells) => set({ spells })}
        />
      )}
      {isGraced(choices) && (
        <ArtPicks
          arts={buyableArts(cwn, chromeRules)}
          picked={choices.arts}
          points={
            artPointsEarned(cwn['art-points'], 1) -
            cyberPenaltyOf(
              cwn,
              startingCyber(choices).map((id) => ({ id })),
              chromeRules.mods,
            )
          }
          skills={chromeRules.magic.artSkills}
          skill={choices.artSkill}
          onChange={(arts) =>
            set({ arts, artSkill: arts.includes('arcane-skill') ? choices.artSkill : null })
          }
          onSkill={(artSkill) => set({ artSkill })}
        />
      )}
      {choices.edges.includes('prodigy') && (
        <Select
          label="Prodigy: make 18 (+3)"
          value={choices.prodigy ?? ''}
          options={attributes(true)}
          onChange={(v) => set({ prodigy: v === '' ? null : (v as Attribute) })}
        />
      )}
      <SkillPicks
        asks={ev.asks}
        prefixes={['edge-', 'grant-']}
        picks={choices.skillPicks}
        label={(k) => {
          const n = Number(k.split('-')[1]);
          return k.startsWith('grant-')
            ? 'Pop Idol bonus skill'
            : `${edgeName(choices.edges[n] ?? '')} bonus skill`;
        }}
        onPick={props.pick}
      />
    </Step>
  );
}

/** 1.6.0: one focus, plus one per Focused; picking one twice takes it to level 2. */
export function FociStep(props: StepProps) {
  const { choices, ev, set } = props;
  const options = cwn.foci.map((f) => ({
    value: f.id,
    label: f.name,
    hint: [f.level1, f.level2].filter(Boolean).join('\n'),
  }));
  return (
    <Step title="4. Foci" status={ev.steps.foci}>
      {Array.from({ length: ev.focusSlots }, (_, n) => {
        const id = choices.foci[n];
        const focus = cwn.foci.find((f) => f.id === id);
        const repeat = id !== undefined && choices.foci.indexOf(id) < n;
        return (
          <div key={n} class="choice">
            <Select
              label={`Focus pick ${n + 1}`}
              value={id ?? ''}
              options={options}
              onChange={(v) => set({ foci: setAt(choices.foci, n, v) })}
            />
            {focus && (
              <p class="hint">
                {repeat ? `Level 2: ${focus.level2 ?? 'none'}` : `Level 1: ${focus.level1}`}
              </p>
            )}
          </div>
        );
      })}
      {ev.foci.some((f) => f.id === 'all-natural') && (
        <Select
          label="All Natural: +1 modifier to"
          value={choices.allNatural ?? ''}
          options={attributes(false)}
          onChange={(v) => set({ allNatural: v === '' ? null : (v as Attribute) })}
        />
      )}
      <SkillPicks
        asks={ev.asks}
        prefixes={['focus-']}
        picks={choices.skillPicks}
        label={(k) => `${focusName(choices.foci[Number(k.split('-')[1])] ?? '')} bonus skill`}
        onPick={props.pick}
      />
    </Step>
  );
}
