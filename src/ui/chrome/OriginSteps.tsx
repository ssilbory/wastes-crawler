import { useState } from 'preact/hooks';
import type { Attribute } from '../../data/schemas/index.ts';
import { unplacedArrayValues } from '../../game/cwn/attributes.ts';
import { BACKGROUND_PICKS, rollBackground } from '../../game/cwn/background.ts';
import type { BackgroundTable } from '../../game/cwn/choices.ts';
import type { Allocation } from '../../rules/cwn/creation.ts';
import {
  CWN_ARRAY,
  CWN_ATTRIBUTES,
  MENTAL,
  PHYSICAL,
  rollCwnScores,
} from '../../rules/cwn/creation.ts';
import type { Rng } from '../../rules/rng.ts';
import { Select, Step } from '../builder/Field.tsx';
import { entryLabel, type StepProps } from './common.ts';
import { attributeHelp, ATTRIBUTE_NAMES, chromeRules, cwn, signed, TRAIT_TEXT } from './data.ts';
import { SkillPicks } from './SkillPicks.tsx';

const attrOptions = (list: readonly Attribute[]) =>
  list.map((a) => ({ value: a, hint: attributeHelp[a], label: ATTRIBUTE_NAMES[a] }));

/** 1.1.1: roll 3d6 in order and make one score 14, or place the array. */
export function AttributesStep(props: StepProps & { rng: Rng }) {
  const { choices, ev, set } = props;
  const a = choices.attributes;
  return (
    <Step title="1. Attributes" status={ev.steps.attributes}>
      <label class="check">
        <input
          type="checkbox"
          checked={choices.magic}
          onChange={(e) => set({ magic: (e.target as HTMLInputElement).checked })}
        />
        Magic: opens the Spellcaster, Summoner, and Graced Edges and the Cast and Summon skills. A
        character made with magic can only join games with magic on.
      </label>
      <div class="actions">
        <button
          type="button"
          title="Roll six scores in order. You can replace one roll with 14."
          onClick={() =>
            set({ attributes: { kind: 'roll', rolled: rollCwnScores(props.rng), swap: null } })
          }
        >
          Roll 3d6 in order
        </button>
        <button
          type="button"
          title="Assign each listed score to one attribute."
          onClick={() => set({ attributes: { kind: 'array', scores: {} } })}
        >
          Place {CWN_ARRAY.join(', ')}
        </button>
      </div>
      {a?.kind === 'roll' && (
        <>
          <p>
            Rolled:{' '}
            {CWN_ATTRIBUTES.map((attr, i) => `${ATTRIBUTE_NAMES[attr]} ${a.rolled[i]}`).join(', ')}
          </p>
          <Select
            label="Make one score 14"
            placeholder="Keep the rolls"
            value={a.swap ?? ''}
            options={attrOptions(CWN_ATTRIBUTES)}
            onChange={(v) =>
              set({ attributes: { ...a, swap: v === '' ? null : (v as Attribute) } })
            }
          />
        </>
      )}
      {a?.kind === 'array' && (
        <div class="grid">
          {CWN_ATTRIBUTES.map((attr) => {
            const current = a.scores[attr];
            const left = unplacedArrayValues(a.scores);
            const values = current === undefined ? left : [current, ...left];
            return (
              <Select
                key={attr}
                label={ATTRIBUTE_NAMES[attr]}
                hint={attributeHelp[attr]}
                value={current === undefined ? '' : String(current)}
                options={values.map((v) => ({ value: String(v), label: String(v) }))}
                onChange={(v) => {
                  const rest = Object.fromEntries(
                    Object.entries(a.scores).filter(([k]) => k !== attr),
                  );
                  const scores = v === '' ? rest : { ...rest, [attr]: Number(v) };
                  set({ attributes: { kind: 'array', scores } });
                }}
              />
            );
          })}
        </div>
      )}
      {ev.modifiers && (
        <p class="hint">
          Modifiers:{' '}
          {CWN_ATTRIBUTES.map((x) => `${x.toUpperCase()} ${signed(ev.modifiers?.[x] ?? 0)}`).join(
            ' · ',
          )}
        </p>
      )}
    </Step>
  );
}

/** A Growth bonus placed on one attribute, or a +2 split between two (1.3.1). */
function AllocationPicker(props: {
  amount: number;
  pool: 'physical' | 'mental' | 'any';
  value: Allocation | null;
  onChange: (a: Allocation | null) => void;
}) {
  const list =
    props.pool === 'physical' ? PHYSICAL : props.pool === 'mental' ? MENTAL : CWN_ATTRIBUTES;
  const parts = Object.keys(props.value ?? {}) as Attribute[];
  const [first, second] = parts;
  const update = (a: string, b: string) => {
    if (a === '') return props.onChange(null);
    if (b === '' || b === a) return props.onChange({ [a]: props.amount });
    props.onChange({ [a]: 1, [b]: 1 });
  };
  return (
    <>
      <Select
        label="Bonus to"
        value={first ?? ''}
        options={attrOptions(list)}
        onChange={(v) => update(v, second ?? '')}
      />
      {props.amount === 2 && (
        <Select
          label="Split with (optional)"
          placeholder="Don't split"
          value={second ?? ''}
          options={attrOptions(list.filter((x) => x !== first))}
          onChange={(v) => update(first ?? '', v)}
        />
      )}
    </>
  );
}

/** 1.3.1: the free skill, then two Learning picks or three rolls. */
export function BackgroundStep(props: StepProps & { rng: Rng }) {
  const { choices, ev, set } = props;
  const bg = choices.background;
  // Races are backgrounds for characters made with magic (8f1).
  const races = choices.magic ? chromeRules.magic.races : [];
  const record = [...cwn.backgrounds, ...races].find((b) => b.id === bg?.id);
  const race = races.find((r) => r.id === bg?.id);
  const [tables, setTables] = useState<BackgroundTable[]>(['growth', 'learning', 'learning']);
  return (
    <Step title="2. Background" status={ev.steps.background}>
      <Select
        label="Background"
        value={bg?.id ?? ''}
        options={[
          ...cwn.backgrounds.map((b) => ({
            value: b.id,
            label: b.name,
            hint: `Free skill: ${entryLabel(b.freeSkill)}`,
          })),
          ...races.map((r) => ({ value: r.id, label: `${r.name} (race)`, hint: r.text })),
        ]}
        onChange={(v) => set({ background: v === '' ? null : { id: v, mode: 'pick', picks: [] } })}
      />
      {race && (
        <p class="hint">
          {race.text} {TRAIT_TEXT[race.trait]}. Cyber costs {race.cyberCostPercent}% more
          {race.cyberStrain > 0 ? `, and each system +${race.cyberStrain} System Strain` : ''}.
        </p>
      )}
      {record && bg && (
        <>
          <p>
            Free skill: <strong>{entryLabel(record.freeSkill)}</strong>. Growth (d6):{' '}
            {record.growth.map(entryLabel).join(', ')}. Learning (d8):{' '}
            {record.learning.map(entryLabel).join(', ')}.
          </p>
          <div class="actions choice-toggle" role="group" aria-label="How to choose">
            <button
              type="button"
              aria-pressed={bg.mode === 'pick'}
              onClick={() => set({ background: { id: bg.id, mode: 'pick', picks: [] } })}
            >
              Pick two Learning skills
            </button>
            <button
              type="button"
              aria-pressed={bg.mode === 'roll'}
              onClick={() =>
                set({
                  background: { id: bg.id, mode: 'roll', rolls: rollBackground(props.rng, tables) },
                })
              }
            >
              Roll three times
            </button>
          </div>
          {bg.mode === 'pick' &&
            Array.from({ length: BACKGROUND_PICKS }, (_, n) => (
              <Select
                key={n}
                label={`Learning pick ${n + 1}`}
                value={bg.picks[n] === undefined ? '' : String(bg.picks[n])}
                options={record.learning.flatMap((e, i) =>
                  e.kind === 'any-skill'
                    ? []
                    : [
                        {
                          value: String(i),
                          label: entryLabel(e),
                          hint:
                            e.kind === 'skill'
                              ? cwn.skills.find((s) => s.id === e.skill)?.text
                              : undefined,
                        },
                      ],
                )}
                onChange={(v) => {
                  const picks = [...bg.picks];
                  if (v === '') picks.splice(n);
                  else picks[n] = Number(v);
                  set({ background: { ...bg, picks } });
                }}
              />
            ))}
          {bg.mode === 'roll' &&
            bg.rolls.map((r, n) => {
              const entry = (r.table === 'growth' ? record.growth : record.learning)[r.index];
              return (
                <div key={n} class="choice">
                  <p>
                    Roll {n + 1}: {r.table === 'growth' ? 'Growth' : 'Learning'} {r.index + 1} —{' '}
                    {entry ? entryLabel(entry) : '?'}
                  </p>
                  {entry?.kind === 'attribute' && (
                    <AllocationPicker
                      amount={entry.amount}
                      pool={entry.pool}
                      value={r.allocation}
                      onChange={(allocation) => {
                        const rolls = bg.rolls.map((x, i) => (i === n ? { ...x, allocation } : x));
                        set({ background: { ...bg, rolls } });
                      }}
                    />
                  )}
                </div>
              );
            })}
          {bg.mode === 'roll' && (
            <>
              <p class="hint">
                Growth (d6) raises attributes, Learning (d8) gives skills. Change the tables and
                reroll if you like.
              </p>
              {tables.map((t, n) => (
                <Select
                  key={n}
                  label={`Roll ${n + 1} on`}
                  value={t}
                  options={[
                    { value: 'growth', label: 'Growth (d6)' },
                    { value: 'learning', label: 'Learning (d8)' },
                  ]}
                  onChange={(v) => {
                    if (v === '') return;
                    setTables(tables.map((x, i) => (i === n ? (v as BackgroundTable) : x)));
                  }}
                />
              ))}
              <div class="actions">
                <button
                  type="button"
                  onClick={() =>
                    set({
                      background: {
                        id: bg.id,
                        mode: 'roll',
                        rolls: rollBackground(props.rng, tables),
                      },
                    })
                  }
                >
                  Reroll
                </button>
              </div>
            </>
          )}
          <SkillPicks
            asks={ev.asks}
            prefixes={['bg-']}
            picks={choices.skillPicks}
            label={(k) =>
              k === 'bg-free' ? 'Free skill' : `Skill for entry ${Number(k.slice(3)) + 1}`
            }
            onPick={props.pick}
          />
        </>
      )}
    </Step>
  );
}
