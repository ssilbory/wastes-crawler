import type { ComponentChildren } from 'preact';
import type { StepStatus } from '../../game/character/creation.ts';
import { HintButton } from '../hint.tsx';

export interface Option {
  value: string;
  label: string;
  hint?: string | undefined;
}

/** A labelled select; the empty value means "not chosen yet". */
export function Select(props: {
  label: string;
  value: string;
  options: readonly Option[];
  onChange: (value: string) => void;
  placeholder?: string | false;
  hint?: string;
}) {
  return (
    <label class="field" title={props.hint}>
      <span>{props.label}</span>
      <select
        value={props.value}
        onChange={(e) => props.onChange((e.target as HTMLSelectElement).value)}
      >
        {props.placeholder !== false && <option value="">{props.placeholder ?? 'Choose…'}</option>}
        {props.options.map((o) => (
          <option key={o.value} value={o.value} title={o.hint}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Step(props: { title: string; status: StepStatus; children: ComponentChildren }) {
  const { status } = props;
  return (
    <section class={`step step-${status.state}`}>
      <h2>
        {props.title}
        {status.state === 'ok' && <span class="tick"> ✓</span>}
      </h2>
      {props.children}
      {status.state === 'error' && (
        <p class="error" role="alert">
          {status.message}
        </p>
      )}
    </section>
  );
}

/** A labeled checkbox; with a title, its ⓘ button sits beside the label, outside it. */
export function Check(props: {
  label: string;
  checked: boolean;
  title?: string;
  onChange: (on: boolean) => void;
}) {
  const box = (
    <label class="check" title={props.title}>
      <input
        type="checkbox"
        checked={props.checked}
        onChange={(e) => props.onChange((e.target as HTMLInputElement).checked)}
      />
      {props.label}
    </label>
  );
  if (!props.title) return box;
  return (
    <div class="check-row">
      {box}
      <HintButton name={props.label} text={props.title} />
    </div>
  );
}
