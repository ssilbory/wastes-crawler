import { Pages } from '../Pages.tsx';
import type { Changes } from './fight.ts';
import './results.css';

/** What the last turns did, in pages when there is more than the strip has room for. */
export function ResultStrip({ changes, live }: { changes: Changes; live: boolean }) {
  const results = changes.results;
  if (!results?.length) return null;
  return (
    <section
      class="fight-results"
      aria-label="Resolved effects"
      aria-live={live ? 'polite' : undefined}
    >
      <Pages label="Effects">
        {results.map(({ heading, summary, lines, cost }, i) => (
          <div key={i} class="fight-result">
            <strong>{heading}</strong>
            {lines.length > 1 ? (
              <details>
                <summary>{summary}</summary>
                <ul>
                  {lines.map((line) => (
                    <li key={line.id} class={line.tone}>
                      {line.text}
                    </li>
                  ))}
                </ul>
              </details>
            ) : (
              <span class={lines[0]?.tone}>{summary}</span>
            )}
            {cost && <small>Spent · {cost}</small>}
          </div>
        ))}
      </Pages>
    </section>
  );
}
