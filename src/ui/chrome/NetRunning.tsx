import { useState } from 'preact/hooks';
import type { WastesWorld } from '../../data/schemas/cwn/index.ts';
import { Pager } from '../Pager.tsx';

type Running = NonNullable<WastesWorld['net']>['running'];

/** The programs kept running on the deck's CPU: pick one to terminate it. */
export function NetRunning(props: {
  running: Running;
  cpu: number;
  name: (id: string) => string;
  onTerminate: (at: number) => void;
}) {
  const { running, name } = props;
  const [picked, setPicked] = useState(0);
  const at = Math.min(picked, running.length - 1);
  return (
    <section aria-label="Running" class="net-running">
      <h2>
        Running ({running.length} of {props.cpu} CPU)
      </h2>
      <Pager
        label="Running programs"
        items={running.map((r, i) => ({ ...r, i }))}
        keyOf={(r) => String(r.i)}
        row={(r) =>
          `${name(r.verb)} ${name(r.subject)} on ${r.node}${r.until ? ` (to round ${r.until})` : ''}`
        }
        selected={String(at)}
        onSelect={(key) => setPicked(Number(key))}
        empty="None running."
      />
      {running.length > 0 && (
        <button type="button" onClick={() => props.onTerminate(at)}>
          Terminate
        </button>
      )}
    </section>
  );
}
