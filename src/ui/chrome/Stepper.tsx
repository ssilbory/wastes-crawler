import { tenthDown, tenths as shown } from '../../render/wastes-split.ts';
import './leave-rig.css';

/** A number from none to `most` in tenths, or whole, by buttons or typed in. */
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
    const next = props.whole ? Math.floor(held) : tenthDown(held);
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
          // The kept number is written back: Preact skips an unchanged value, leaving what was typed.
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
