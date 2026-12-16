import type { Payment } from '../../game/cwn/wastes/money.ts';

/** What to pay in. */
export function PaySelect<P extends Payment>(props: {
  label: string;
  /** Said to a screen reader, where the page has several of these. */
  name?: string;
  pays: readonly P[];
  value: P;
  onChange: (pay: P) => void;
}) {
  return (
    <label>
      <span>{props.label}</span>
      <select
        aria-label={props.name}
        value={props.value}
        onChange={(e) => props.onChange(e.currentTarget.value as P)}
      >
        {props.pays.map((p) => (
          <option key={p} value={p}>
            {p}
          </option>
        ))}
      </select>
    </label>
  );
}
