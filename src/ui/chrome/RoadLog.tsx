import type { WastesWorld } from '../../data/schemas/cwn/index.ts';

/** The road log's latest lines, on every page of the wastes game. */
export function RoadLog(props: { world: WastesWorld; lines: number }) {
  return (
    <section class="sheet" aria-label="Road log">
      <h2>Log</h2>
      <ol class="wastes-log">
        {props.world.log.slice(-props.lines).map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ol>
    </section>
  );
}
