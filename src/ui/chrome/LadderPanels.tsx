import { ContractEntry } from './ContractEntry.tsx';
import { hasLevelChoices, levelProgress } from './level-progress.ts';
import { attributeHelp } from './data.ts';
import { usePressHint } from '../hint.tsx';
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
import { nextRung, rungOf, seeEnding } from '../../game/cwn/crawl/ladder.ts';
import { replaceOperator, type WastesContext } from '../../game/cwn/wastes/world.ts';
import type { Rng } from '../../rules/rng.ts';
import { Select } from '../builder/Field.tsx';
import { play as playSound } from '../sound.ts';

type Play = (fn: (w: WastesWorld, rng: Rng) => string | null) => void;

/** The next boss to hunt, and what the beaten ones gave away. */
export function LeadsPanel(props: { ctx: WastesContext; world: WastesWorld }) {
  const { ctx, world } = props;
  const next = nextRung(ctx, world);
  const site = next && ctx.crawl.sites.find((s) => s.id === next.site);
  const map = next && ctx.content.maps.find((m) => m.sites.some((s) => s.crawl === next.site));
  return (
    <section class="sheet" aria-label="Leads">
      <h2>Leads</h2>
      {world.contract !== 'available' && <ContractEntry content={ctx.content} world={world} />}
      {next ? (
        <p>
          <strong>{next.boss?.name ?? 'The Warden'}</strong>, at {site?.name} ({map?.name}):{' '}
          {next.briefing}
        </p>
      ) : (
        <p>The Warden is dead. The wastes are yours to roam.</p>
      )}
      {world.ladder.beaten.length > 0 && (
        <ol>
          {world.ladder.beaten.map((id) => (
            <li key={id}>{rungOf(ctx, id).intel}</li>
          ))}
        </ol>
      )}
    </section>
  );
}

const ATTRS: Attribute[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];

/** One operator's level-up choices: skill points, attribute boosts, Focus and Edge picks. */
function LevelUp(props: { ctx: WastesContext; o: Operator; play: Play }) {
  const pressHint = usePressHint();
  const { ctx, o, play } = props;
  const skills = ctx.data.skills.filter((s) => o.magic || !s.magic);
  const [skill, setSkill] = useState(skills[0]?.id ?? '');
  const [attr, setAttr] = useState<Attribute>('str');
  const [focus, setFocus] = useState(ctx.data.foci[0]?.id ?? '');
  const [edge, setEdge] = useState('');
  const [bonus, setBonus] = useState('');
  const apply = (fn: (o: Operator) => Result) =>
    play((w) => {
      const r = fn(w.crew.find((x) => x.id === o.id) as Operator);
      if (!r.ok) return r.reason;
      const { skillPoints, pendingFoci, pendingEdges } = r.operator;
      if (skillPoints + pendingFoci + pendingEdges === 0) playSound('level');
      replaceOperator(w, o.id, r.operator);
      return null;
    });
  const picked = ctx.data.foci.find((f) => f.id === focus);
  const pickedEdge = ctx.data.edges.find((e) => e.id === edge);
  const open = [...(picked?.bonusSkills ?? []), ...(pickedEdge?.bonusSkills ?? [])]
    .map((g) => grantChoices(ctx.data, g, o.magic))
    .find((c) => c.length > 1);
  return (
    <div
      id={`crew-level-${o.id}`}
      tabIndex={-1}
      role="group"
      aria-label={`${o.name} levels up`}
      {...pressHint}
    >
      <h3>
        {o.name}, level {o.level}: {o.skillPoints} skill points
        {o.pendingFoci > 0 ? `, ${o.pendingFoci} Focus pick` : ''}
        {o.pendingEdges > 0 ? `, an Edge pick` : ''}
      </h3>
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

/** Level-ups waiting at the rig (CWN 2.7.1). */
export function LevelUpPanel(props: {
  ctx: WastesContext;
  world: WastesWorld;
  play: Play;
  onCharacter: (id: string) => void;
}) {
  const { crew } = props.world;
  const ready = crew.filter(hasLevelChoices);
  const { xp } = props.ctx.ladder;
  return (
    <section class="sheet crew-levels" id="crew-levels" tabIndex={-1} aria-label="Level ups">
      <h2>Crew and level ups</h2>
      <ul class="crew-sheets">
        {crew.map((o) => (
          <li key={o.id}>
            <button type="button" onClick={() => props.onCharacter(o.id)}>
              {o.name} · Sheet and inventory
            </button>
            <span>{levelProgress(o)}</span>
          </li>
        ))}
      </ul>
      <p class="hint">
        Levels apply automatically. Each operator earns {xp.clearedSite} XP for clearing a crawl
        site and {xp.boss} XP for beating a boss. Road fights give no XP.
      </p>
      {ready.length === 0 && <p>No points or picks to spend.</p>}
      {ready.map((o) => (
        <LevelUp key={o.id} ctx={props.ctx} o={o} play={props.play} />
      ))}
    </section>
  );
}

/** The ending (Sam's call): read once, then the crew roams on. */
export function EndingScreen(props: { ctx: WastesContext; play: Play }) {
  const { ending } = props.ctx.ladder;
  return (
    <div class="builder chrome-list">
      <main>
        <section class="sheet" aria-label="The ending">
          <h1>{ending.title}</h1>
          {ending.text.map((p) => (
            <p key={p}>{p}</p>
          ))}
          <button
            type="button"
            class="create"
            onClick={() =>
              props.play((w) => {
                seeEnding(w);
                return null;
              })
            }
          >
            Keep roaming
          </button>
        </section>
      </main>
    </div>
  );
}
