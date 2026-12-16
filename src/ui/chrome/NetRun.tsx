import { Select } from '../builder/Field.tsx';

type Options = { value: string; label: string }[];

/** The program to run and at what, and the rest of what a hacker does in a round. */
export function NetRun(props: {
  verbs: Options;
  verb: string;
  onVerb: (id: string) => void;
  subjects: Options;
  subject: string;
  onSubject: (id: string) => void;
  targets: Options;
  target: string;
  onTarget: (key: string) => void;
  /** The Hacker edge's second Main action a round. */
  freeMain: boolean;
  /** Knocked out cold: the rounds pass without them. */
  out: boolean;
  onRun: (as: 'main' | 'free') => void;
  onCopy: () => void;
  onEnd: () => void;
  onWait: () => void;
  onJackOut: () => void;
  onCrew: () => void;
}) {
  const button = (label: string, onClick: () => void) => (
    <button type="button" onClick={onClick}>
      {label}
    </button>
  );
  return (
    <section aria-label="Run a program" class="net-run">
      <h2>Run a program</h2>
      <div class="net-fields">
        <Select label="Verb" value={props.verb} options={props.verbs} onChange={props.onVerb} />
        <Select
          label="Subject"
          value={props.subject}
          options={props.subjects}
          onChange={props.onSubject}
        />
        <Select
          label="Target"
          value={props.target}
          options={props.targets}
          onChange={props.onTarget}
        />
      </div>
      <div class="net-actions">
        {button('Run (Main)', () => props.onRun('main'))}
        {props.freeMain && button('Run (free Main)', () => props.onRun('free'))}
        {button('Copy a datafile', props.onCopy)}
        {props.out ? button('Wait it out', props.onWait) : button('End round', props.onEnd)}
        {button('Jack out', props.onJackOut)}
        {button('Back to the crew', props.onCrew)}
      </div>
    </section>
  );
}
