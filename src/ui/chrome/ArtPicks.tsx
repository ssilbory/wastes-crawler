import type { GracedArt } from '../../data/schemas/cwn/index.ts';
import { Select } from '../builder/Field.tsx';
import { skillName } from './data.ts';

/** The Graced's arts to tick at creation, within the art points (CWN 6.3.1). */
export function ArtPicks(props: {
  arts: readonly GracedArt[];
  picked: readonly string[];
  points: number;
  skills: readonly string[];
  skill: string | null;
  onChange: (picked: string[]) => void;
  onSkill: (skill: string | null) => void;
}) {
  const has = (id: string) => props.picked.includes(id);
  const spent = props.arts.filter((a) => has(a.id)).reduce((t, a) => t + a.cost, 0);
  const toggle = (id: string) =>
    props.onChange(has(id) ? props.picked.filter((s) => s !== id) : [...props.picked, id]);
  return (
    <fieldset class="spells">
      <legend>
        Graced: arts ({spent} of {Math.max(0, props.points)} art points; the rest are saved)
      </legend>
      {props.arts.map((a) => (
        <label key={a.id} class="check" title={a.text}>
          <input
            type="checkbox"
            checked={has(a.id)}
            disabled={!has(a.id) && spent + a.cost > props.points}
            onChange={() => toggle(a.id)}
          />
          {a.name} <span class="hint">({a.cost})</span>
        </label>
      ))}
      {has('arcane-skill') && (
        <Select
          label="Arcane Skill improves"
          value={props.skill ?? ''}
          placeholder="Pick a skill"
          options={props.skills.map((s) => ({ value: s, label: skillName(s) }))}
          onChange={(s) => props.onSkill(s === '' ? null : s)}
        />
      )}
    </fieldset>
  );
}
