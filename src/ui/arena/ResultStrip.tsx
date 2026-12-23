import type { Changes } from './fight.ts';
import './results.css';

export function ResultStrip({ changes }: { changes: Changes }) {
  const results = changes.results;
  if (!results?.length) return null;
  return (
    <section class="fight-results" aria-label="Resolved effects" aria-live="polite">
      {results.map(({ heading, summary, lines, cost }, i) => (
        <div key={i}>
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
    </section>
  );
}
