import { HACKER_PICKS } from '../../rules/cwn/hacking.ts';
import { Step } from '../builder/Field.tsx';
import type { StepProps } from './common.ts';
import { cwn, dollars } from './data.ts';

/** 1.5.2 Hacker: eight Verbs or Subjects, with a scrap deck and a Cranial Jack. */
export function ProgramsStep(props: StepProps) {
  const { choices, ev, set } = props;
  if (!choices.edges.includes('hacker')) {
    return (
      <Step title="5b. Programs" status={ev.steps.programs}>
        <p>
          Only the Hacker Edge starts with programs. Others buy them from codesmiths or write them.
        </p>
      </Step>
    );
  }
  const has = (id: string) => choices.programs.includes(id);
  const toggle = (id: string) =>
    set({
      programs: has(id) ? choices.programs.filter((p) => p !== id) : [...choices.programs, id],
    });
  const row = (p: { id: string; name: string; cost: number; text: string }, detail: string) => (
    <tr key={p.id} title={p.text}>
      <td>
        <label class="check">
          <input
            type="checkbox"
            checked={has(p.id)}
            disabled={!has(p.id) && choices.programs.length >= HACKER_PICKS}
            onChange={() => toggle(p.id)}
          />
          {p.name}
        </label>
      </td>
      <td>{detail}</td>
      <td>{dollars(p.cost)}</td>
    </tr>
  );
  return (
    <Step title="5b. Programs" status={ev.steps.programs}>
      <p>
        The Hacker Edge starts with a Cranial Jack, a scrap deck, a three-slot memory stick, and{' '}
        {HACKER_PICKS} Verbs or Subjects ({choices.programs.length} picked). A program pairs a Verb
        with a Subject it can act on (4.3).
      </p>
      <details open>
        <summary>Verbs</summary>
        <table class="shop">
          <tbody>
            {cwn['program-verbs'].map((v) =>
              row(v, `on ${v.targets.join('/')}, ${v.access} Access`),
            )}
          </tbody>
        </table>
      </details>
      <details open>
        <summary>Subjects</summary>
        <table class="shop">
          <tbody>{cwn['program-subjects'].map((s) => row(s, s.type))}</tbody>
        </table>
      </details>
    </Step>
  );
}
