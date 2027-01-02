import type { Attribute, Character } from '../../data/schemas/index.ts';
import { ATTRIBUTES } from '../../game/character/attributes.ts';
import type { Sheet } from '../../game/character/derived.ts';
import type { EquipmentSummary } from '../../game/character/equipment.ts';
import { focusInfo } from '../../game/character/foci.ts';
import { heldTraditions } from '../../game/character/magic.ts';
import type { Skills } from '../../game/character/skills.ts';
import { attackText } from '../../render/attack-view.ts';
import { castingText } from '../../render/casting-view.ts';
import { artHint, focusHint, spellHint } from '../../render/describe-view.ts';
import { formDetails, formHint } from '../../render/form-details.ts';
import type { AttributeScores } from '../../rules/attributes.ts';
import type { SaveType } from '../../rules/saves.ts';
import { Hint, HintButton } from '../hint.tsx';
import { ATTRIBUTE_NAMES, className, data, signed, skillName } from './data.ts';
import { crowns, entryName } from './GearStep.tsx';
import { artName, spellName } from './MagicStep.tsx';

// The parts of a character's sheet, laid out whole by Sheet.tsx and a tab at a time by SheetTabs.tsx.

const SAVES: readonly SaveType[] = ['physical', 'evasion', 'mental', 'luck'];
const cap = (s: string) => s[0]?.toUpperCase() + s.slice(1);

export function Attributes(props: {
  scores: AttributeScores | null;
  modifiers: Record<Attribute, number> | null;
}) {
  return (
    <table class="attributes">
      <tbody>
        {ATTRIBUTES.map((a) => (
          <tr key={a}>
            <th>{ATTRIBUTE_NAMES[a]}</th>
            <td>{props.scores ? props.scores[a] : '–'}</td>
            <td>{props.modifiers ? signed(props.modifiers[a]) : ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Saves(props: { saves: Record<SaveType, number> | null }) {
  return (
    <dl class="saves">
      {SAVES.map((s) => (
        <div key={s}>
          <dt>{cap(s)}</dt>
          <dd>{props.saves ? `${props.saves[s]}+` : '–'}</dd>
        </div>
      ))}
    </dl>
  );
}

export function SkillList(props: { skills: Skills }) {
  const entries = Object.entries(props.skills).sort(([a], [b]) => a.localeCompare(b));
  if (entries.length === 0) return <p class="hint">No skills yet.</p>;
  return (
    <ul class="skills">
      {entries.map(([id, level]) => (
        <li key={id}>
          {skillName(id)}-{level}
        </li>
      ))}
    </ul>
  );
}

export function Equipment(props: { equipment: EquipmentSummary }) {
  const { armorClass, attacks, load } = props.equipment;
  return (
    <>
      <p>
        AC {armorClass}. Load: Readied {load.readied}/{load.readiedLimit}, Stowed {load.stowed}/
        {load.stowedLimit}
        {load.state === 'ok' ? '' : ` (${load.state})`}.
      </p>
      <h3>Attacks</h3>
      <ul class="skills attacks">
        {attacks.map((a) => (
          <li key={`${a.id}-${a.mode}`}>{attackText(a)}</li>
        ))}
      </ul>
    </>
  );
}

/** Their people, class, level, and background in a line. */
export function WhoLine(props: { character: Character; sheet: Sheet }) {
  const c = props.character;
  const record = data.content.peoples.find((p) => p.id === c.people);
  const lineage = record?.lineages?.find((l) => l.id === c.lineage)?.name;
  const people = `${record?.name ?? c.people}${lineage ? ` (${lineage})` : ''}`;
  const background = data.content.backgrounds.find((b) => b.id === c.background)?.name;
  return (
    <p>
      {people} {className(c.classes.current)}, level {props.sheet.level}. Background:{' '}
      {background ?? c.background}.
    </p>
  );
}

/** The goal, the attributes, and the numbers drawn from them. */
export function Numbers(props: { character: Character; sheet: Sheet }) {
  const { character: c, sheet } = props;
  return (
    <>
      {c.goal && <p>Goal: {c.goal}</p>}
      <Attributes scores={sheet.scores} modifiers={sheet.modifiers} />
      <dl class="stats">
        <div>
          <dt>HP</dt>
          <dd>
            {c.hp.current}/{c.hp.max}
          </dd>
        </div>
        <div>
          <dt>Attack bonus</dt>
          <dd>{signed(sheet.attackBonus)}</dd>
        </div>
        <div>
          <dt>System Strain</dt>
          <dd>
            {c.strain.value}/{sheet.strainMax}
          </dd>
        </div>
        <div>
          <dt>Size</dt>
          <dd>{sheet.size}</dd>
        </div>
        <div>
          <dt>XP</dt>
          <dd>{c.xp}</dd>
        </div>
      </dl>
      <h3>Saves</h3>
      <Saves saves={sheet.saves} />
    </>
  );
}

/** The pack and the purse. */
export function Pack(props: { character: Character }) {
  const c = props.character;
  return (
    <>
      <h3>Inventory</h3>
      <ul class="skills">
        {c.inventory.map((e, i) => (
          <li key={i}>
            {entryName(e)}: {e.location}
          </li>
        ))}
      </ul>
      <p>Purse: {crowns(Math.round(c.crowns * 10))}.</p>
    </>
  );
}

/** What a caster can cast in a day, and their arts. */
export function Casting(props: { character: Character; magic: NonNullable<Sheet['magic']> }) {
  const { character: c, magic } = props;
  return (
    <>
      <h3>Magic</h3>
      <p>
        {c.arts.length > 0 && `Effort ${magic.effort}. `}
        {castingText(
          magic.slots,
          magic.points,
          heldTraditions(data, c.classes).some((t) => t.tradition === 'blood-priest'),
        )}
        {magic.canCast ? '' : ' Armor or a shield blocks casting.'}
      </p>
      {c.arts.length > 0 && (
        <p>
          Arts:{' '}
          {c.arts.map((id, i) => (
            <span key={id}>
              {i > 0 ? ', ' : ''}
              <Hint name={artName(id)} text={artHint(data, id)}>
                {artName(id)}
              </Hint>
            </span>
          ))}
          .
        </p>
      )}
    </>
  );
}

export function Spells(props: { character: Character }) {
  const { known, prepared } = props.character.spells;
  return (
    <ul class="skills">
      {known.map((id) => (
        <li key={id}>
          <Hint name={spellName(id)} text={spellHint(data, id)}>
            {spellName(id)}
          </Hint>
          {prepared.includes(id) ? ' (prepared)' : ''}
        </li>
      ))}
    </ul>
  );
}

export function Foci(props: { character: Character }) {
  return (
    <>
      <h3>Foci</h3>
      <ul class="skills">
        {props.character.foci.map((f) => (
          <li key={`${f.id}-${f.attribute ?? ''}`}>
            <Hint
              name={`${focusInfo(data, f.id)?.name ?? f.id}-${f.level}`}
              text={focusHint(data, f.id, f.level)}
            >
              {focusInfo(data, f.id)?.name ?? f.id}-{f.level}
            </Hint>
            {f.attribute ? ` (${ATTRIBUTE_NAMES[f.attribute]})` : ''}
          </li>
        ))}
      </ul>
    </>
  );
}

/** Each of a Skinshifter's forms: its arts, and what wearing it changes (1.5.15). */
export function Forms(props: { character: Character }) {
  return (
    <ul class="forms">
      {formDetails(data, props.character).map((f, i) => (
        <li key={`${i}-${f.name}`}>
          <strong class="has-hint" title={formHint(f)}>
            {f.name}
          </strong>
          <HintButton name={f.name} text={formHint(f)} /> ({f.shape}
          {f.arts.length > 0 ? ': ' : ''}
          {f.arts.map((a, i) => (
            <span key={a.id}>
              {i > 0 ? ', ' : ''}
              <Hint name={a.name} text={a.hint}>
                {a.name}
              </Hint>
            </span>
          ))}
          )
          <ul>
            {(f.changes.length > 0 ? f.changes : ['No change to the sheet.']).map((line, j) => (
              <li key={j}>{line}</li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
