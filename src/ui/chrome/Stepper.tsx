import './leave-rig.css';

/** Down to a tenth, as fuel is shown. */
const shown = (n: number) => String(Math.floor(n * 10 + 1e-9) / 10);

/** A number from none to `most`, by buttons or typed in. */
export function Stepper(props: {
  label: string;
  value: number;
  most: number;
  step: number;
  /** Whole numbers only. */
  whole?: boolean;
  onChange: (n: number) => void;
}) {
  const { label, value, most, step } = props;
  const set = (n: number) => {
    const held = Math.min(most, Math.max(0, Number.isFinite(n) ? n : 0));
    const next = props.whole ? Math.floor(held) : held;
    props.onChange(next);
    return next;
  };
  return (
    <div class="stepper" role="group" aria-label={label}>
      <span>{label}</span>
      <button
        type="button"
        aria-label={`${label}: less`}
        disabled={value <= 0}
        onClick={() => set(value - step)}
      >
        −
      </button>
      <input
        type="number"
        inputMode="decimal"
        aria-label={label}
        min={0}
        max={most}
        step="any"
        value={shown(value)}
        onChange={(e) => {
          // What was typed past the limit stays in the box if the number kept is the same as before.
          e.currentTarget.value = shown(set(Number(e.currentTarget.value)));
        }}
      />
      <button
        type="button"
        aria-label={`${label}: more`}
        disabled={value >= most}
        onClick={() => set(value + step)}
      >
        +
      </button>
      <span class="hint">of {shown(most)}</span>
    </div>
  );
}
