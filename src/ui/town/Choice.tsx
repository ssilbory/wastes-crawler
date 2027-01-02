import type { ComponentChildren } from 'preact';
import type { Size } from '../../game/character/gear.ts';
import type { Member } from '../../game/world/types.ts';

/** One choice of a form, in its `.button-lines`. */
export function Choice(props: {
  label: string;
  /** A picture of what is picked. */
  icon?: ComponentChildren;
  value: string;
  options: readonly { value: string; label: string }[];
  disabled?: boolean;
  onPick: (value: string) => void;
}) {
  return (
    <label>
      <span>
        {props.label} {props.icon}
      </span>{' '}
      <select
        value={props.value}
        disabled={props.disabled}
        onChange={(e) => props.onPick(e.currentTarget.value)}
      >
        {props.options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Which member does it, or has it done for them. */
export const MemberChoice = (props: {
  label: string;
  members: readonly Member[];
  value: string;
  text?: (m: Member) => string;
  onPick: (id: string) => void;
}) => (
  <Choice
    label={props.label}
    value={props.value}
    options={props.members.map((m) => ({
      value: m.id,
      label: props.text?.(m) ?? m.character.name,
    }))}
    onPick={props.onPick}
  />
);

/** The size a suit of armor comes in. */
export const SizeChoice = (props: { value: Size; onPick: (size: Size) => void }) => (
  <Choice
    label="Size"
    value={props.value}
    options={[
      { value: 'standard', label: 'standard' },
      { value: 'small', label: 'small' },
    ]}
    onPick={(v) => props.onPick(v as Size)}
  />
);
