import type { Spell } from '../../data/schemas/cwn/index.ts';

/** Spells to tick, at most so many: the Spellcaster's starting four, or a mage's prepared ones. */
export function SpellPicks(props: {
  label: string;
  spells: readonly Spell[];
  picked: readonly string[];
  max: number;
  onChange: (picked: string[]) => void;
}) {
  const has = (id: string) => props.picked.includes(id);
  const toggle = (id: string) =>
    props.onChange(has(id) ? props.picked.filter((s) => s !== id) : [...props.picked, id]);
  return (
    <fieldset class="spells">
      <legend>
        {props.label} ({props.picked.length} of {props.max})
      </legend>
      {props.spells.map((s) => (
        <label key={s.id} class="check" title={s.text}>
          <input
            type="checkbox"
            checked={has(s.id)}
            disabled={!has(s.id) && props.picked.length >= props.max}
            onChange={() => toggle(s.id)}
          />
          {s.name} <span class="hint">({s.effort.join('/')})</span>
        </label>
      ))}
    </fieldset>
  );
}
