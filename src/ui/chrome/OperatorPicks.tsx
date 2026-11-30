import type { Operator } from '../../data/schemas/cwn/index.ts';

/** Ticking operators for a skirmish. */
export function OperatorPicks(props: {
  operators: readonly Operator[];
  picked: readonly string[];
  onChange: (ids: string[]) => void;
}) {
  const { picked } = props;
  return (
    <fieldset>
      <legend>Operators</legend>
      {props.operators.map((o) => (
        <label key={o.id} class="check">
          <input
            type="checkbox"
            checked={picked.includes(o.id)}
            onChange={(e) =>
              props.onChange(
                (e.target as HTMLInputElement).checked
                  ? [...picked, o.id]
                  : picked.filter((p) => p !== o.id),
              )
            }
          />
          {o.name}
        </label>
      ))}
    </fieldset>
  );
}
