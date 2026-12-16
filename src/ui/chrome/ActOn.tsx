import { useState } from 'preact/hooks';
import { Select } from '../builder/Field.tsx';

/** One order for each of several: a button for the only one, or a select of them and one button. */
export function ActOn(props: {
  /** What the select picks from. */
  label: string;
  items: readonly { id: string; name: string }[];
  /** The button's words for one of them. */
  order: (name: string) => string;
  onAct: (id: string) => void;
}) {
  const [picked, setPicked] = useState('');
  const item = props.items.find((x) => x.id === picked) ?? props.items[0];
  if (!item) return null;
  return (
    <>
      {props.items.length > 1 && (
        <Select
          label={props.label}
          value={item.id}
          options={props.items.map((x) => ({ value: x.id, label: x.name }))}
          onChange={setPicked}
        />
      )}
      <button type="button" onClick={() => props.onAct(item.id)}>
        {props.order(item.name)}
      </button>
    </>
  );
}
