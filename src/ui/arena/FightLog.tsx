import { useState } from 'preact/hooks';
import type { SideId } from '../../game/combat/types.ts';
import { logLines, type LogFilter } from '../../render/fight-log.ts';
import { LogWindow } from '../LogWindow.tsx';

/**
 * The fight so far, newest line first. With `sides`, it can show only the lines from one side's
 * turns (src/render/fight-log.ts).
 */
export function BattleLog(props: {
  lines: readonly string[];
  from: number;
  sides?: readonly (SideId | null)[] | null;
  /** Each side's name for its filter, such as "The party". */
  names: Record<SideId, string>;
  /** In a window of its own, which names it. */
  sheet?: boolean;
  /** Off where the screen reads each line out by itself (LiveLog). */
  live?: boolean;
}) {
  const { names, sheet = false, live = true } = props;
  const [filter, setFilter] = useState<LogFilter>('all');
  const filters: [LogFilter, string][] = [
    ['all', 'All'],
    ['party', names.party],
    ['enemy', names.enemy],
  ];
  const lines = logLines(props.lines, props.sides ?? null, filter)
    .map((l) => ({ key: l.index, text: l.text, fresh: l.index >= props.from }))
    .reverse();
  return (
    <LogWindow
      label="Battle log"
      heading={!sheet && 'Log'}
      aside={props.sides && !sheet && <LogFilters {...{ filters, filter, setFilter }} />}
      tools={props.sides && sheet && <LogFilters {...{ filters, filter, setFilter }} />}
      lines={lines}
      newest="top"
      rows={1}
      fill
      live={live}
    />
  );
}

function LogFilters(props: {
  filters: [LogFilter, string][];
  filter: LogFilter;
  setFilter: (filter: LogFilter) => void;
}) {
  return (
    <div class="log-filters" role="group" aria-label="Show the turns of">
      {props.filters.map(([f, label]) => (
        <button
          key={f}
          type="button"
          class="secondary"
          aria-pressed={props.filter === f}
          onClick={() => props.setFilter(f)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/**
 * Every line of the turns just taken, for a screen reader on a phone, whose log is behind a button.
 * It stays from the first turn to the result: a region that comes with its words is not read out.
 */
export function LiveLog(props: { lines: readonly string[]; from: number }) {
  return (
    <ol class="sr-only" role="log" aria-live="polite" aria-label="Latest in the fight">
      {props.lines.slice(props.from).map((text, i) => (
        <li key={props.from + i}>{text}</li>
      ))}
    </ol>
  );
}

/** The newest line, for a phone's eyes: LiveLog reads it out. */
export function FightNote({ lines }: { lines: readonly string[] }) {
  return (
    <p class="latest-result" aria-hidden="true" title={lines.at(-1)}>
      {lines.at(-1)}
    </p>
  );
}
