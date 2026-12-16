import { useState } from 'preact/hooks';
import type { Attribute } from '../../data/schemas/index.ts';
import type { Operator, WastesWorld } from '../../data/schemas/cwn/index.ts';
import {
  boostAttribute,
  grantChoices,
  raiseSkill,
  takeEdge,
  takeFocus,
  type Result,
} from '../../game/cwn/advance.ts';
import { seeLevelUp } from '../../game/cwn/wastes/level-ups.ts';
import { replaceOperator, type WastesContext } from '../../game/cwn/wastes/world.ts';
import { cwnLevelSummary } from '../../render/cwn-level-view.ts';
import type { Rng } from '../../rules/rng.ts';
import { Select } from '../builder/Field.tsx';
import { usePressHint } from '../hint.tsx';
import { play as playSound } from '../sound.ts';
import { Pages } from '../Pages.tsx';
import { Popup } from '../Popup.tsx';
import { attributeHelp } from './data.ts';
import { hasLevelChoices } from '../../render/level-progress.ts';
import './wastes-page.css';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

const ATTRS: Attribute[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

/** One operator's level-up choices: skill points, attribute boosts, Focus and Edge picks. */
function LevelUpPicks(props: {
  ctx: WastesContext;
  o: Operator;
  play: Play;
  onRefused: (why: string | null) => void;
}) {
  const pressHint = usePressHint();
  const { ctx, o, play } = props;
  const skills = ctx.data.skills.filter((s) => o.magic || !s.magic);
  const [skill, setSkill] = useState(skills[0]?.id ?? '');
  const [attr, setAttr] = useState<Attribute>('str');
  const [focus, setFocus] = useState(ctx.data.foci[0]?.id ?? '');
  const [edge, setEdge] = useState('');
  const [bonus, setBonus] = useState('');
  const apply = (fn: (o: Operator) => Result) => {
    let why: string | null = null;
    play((w) => {
      const r = fn(w.crew.find((x) => x.id === o.id) as Operator);
      if (!r.ok) {
        why = r.reason;
        return null;
      }
      const { skillPoints, pendingFoci, pendingEdges } = r.operator;
      if (skillPoints + pendingFoci + pendingEdges === 0) playSound('level');
      replaceOperator(w, o.id, r.operator);
      return null;
    });
    props.onRefused(why);
  };
  const picked = ctx.data.foci.find((f) => f.id === focus);
  const pickedEdge = ctx.data.edges.find((e) => e.id === edge);
  const open = [...(picked?.bonusSkills ?? []), ...(pickedEdge?.bonusSkills ?? [])]
    .map((g) => grantChoices(ctx.data, g, o.magic))
    .find((c) => c.length > 1);
  return (
    <div role="group" aria-label="Points and picks" {...pressHint}>
      <div class="actions">
        <Select
          label="Skill"
          value={skill}
          options={skills.map((s) => ({
            value: s.id,
            hint: s.text,
            label: `${s.name} (${o.skills[s.id] ?? '-'})`,
          }))}
          onChange={setSkill}
        />
        <button type="button" onClick={() => apply((x) => raiseSkill(x, skill))}>
          Raise skill
        </button>
      </div>
      <div class="actions">
        <Select
          label="Attribute"
          value={attr}
          options={ATTRS.map((a) => ({
            value: a,
            hint: attributeHelp[a],
            label: `${a} ${o.scores[a]}`,
          }))}
          onChange={(v) => setAttr(v as Attribute)}
        />
        <button type="button" onClick={() => apply((x) => boostAttribute(x, attr))}>
          Boost (+1)
        </button>
      </div>
      {open && (
        <Select
          label="Bonus skill"
          value={bonus}
          options={[
            { value: '', label: 'choose…' },
            ...open.map((s) => ({
              value: s,
              label: s,
              hint: skills.find((skill) => skill.id === s)?.text,
            })),
          ]}
          onChange={setBonus}
        />
      )}
      {o.pendingFoci > 0 && (
        <div class="actions">
          <Select
            label="Focus"
            value={focus}
            options={ctx.data.foci.map((f) => ({
              value: f.id,
              label: f.name,
              hint: [f.level1, f.level2].filter(Boolean).join('\n'),
            }))}
            onChange={setFocus}
          />
          <button
            type="button"
            onClick={() => apply((x) => takeFocus(ctx.data, x, focus, bonus || null))}
          >
            Take Focus
          </button>
        </div>
      )}
      {o.pendingEdges > 0 && (
        <div class="actions">
          <Select
            label="Edge"
            value={edge}
            options={[
              { value: '', label: 'choose…' },
              ...ctx.data.edges
                .filter((e) => !e.magic)
                .map((e) => ({ value: e.id, label: e.name, hint: e.text })),
            ]}
            onChange={setEdge}
          />
          <button
            type="button"
            onClick={() => apply((x) => takeEdge(ctx.data, x, edge, bonus || null))}
          >
            Take Edge
          </button>
        </div>
      )}
    </div>
  );
}

/** What an operator's levels brought, and their points and picks to spend (CWN 2.7.1). */
export function LevelUpDialog(props: {
  ctx: WastesContext;
  world: WastesWorld;
  id: string;
  play: Play;
  onClose: () => void;
}) {
  const { ctx, world, play } = props;
  const o = world.crew.find((x) => x.id === props.id);
  // The dialog keeps its own refusal, so the screen behind it doesn't show it too.
  const [refused, setRefused] = useState<string | null>(null);
  if (!o) return null;
  const close = () => {
    play((w) => {
      seeLevelUp(w, o.id);
      return null;
    });
    props.onClose();
  };
  const lines = cwnLevelSummary(ctx.data, ctx.rules, o, world.levelUps[o.id] ?? null);
  return (
    <Popup
      size="screen"
      class="wastes-popup"
      label={`Level up: ${o.name}`}
      title={`Level up: ${o.name}`}
      onClose={close}
    >
      {refused && (
        <p class="error" role="alert">
          {refused}
        </p>
      )}
      <Pages label={`Level ${o.level}`}>
        <section class="level-up" aria-label="What the level brings">
          <ul>
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
          {hasLevelChoices(o) && (
            <LevelUpPicks ctx={ctx} o={o} play={play} onRefused={setRefused} />
          )}
        </section>
      </Pages>
    </Popup>
  );
}

/** Opens the level-up dialog at the rig for each operator whose new levels haven't been seen. */
export function LevelUpPrompt(props: { ctx: WastesContext; world: WastesWorld; play: Play }) {
  const { world } = props;
  const next = world.over ? undefined : world.crew.find((o) => world.levelUps[o.id]);
  if (!next) return null;
  return <LevelUpDialog key={next.id} {...props} id={next.id} onClose={() => undefined} />;
}
