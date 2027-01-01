import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { World } from '../../game/world/types.ts';
import { filterLog, LOG_FILTERS, type LogFilter } from '../../render/log-view.ts';
import { warlordViews } from '../../render/warlord-view.ts';
import { data } from '../builder/data.ts';
import { LogWindow } from '../LogWindow.tsx';
import { Popup } from '../Popup.tsx';

/** Where the warlord to go for next holds out, or that all have fallen; null where there are none. */
function warlordLead(w: World): string | null {
  const warlords = warlordViews(w, data);
  if (warlords.length === 0) return null;
  const lead = warlords.find((lord) => !lord.fallen);
  return lead
    ? `${lead.name} holds ${lead.stronghold} in ${lead.map}. Defeat the warlord there to scatter their warband.`
    : 'All the Wastes warlords have fallen.';
}

/** Opens the journal; the screen holds whether it is open, so it stays so as its bar changes. */
export function JournalButton(props: { onOpen: () => void }) {
  return (
    <button type="button" class="exploration-journal" aria-haspopup="dialog" onClick={props.onOpen}>
      Journal
    </button>
  );
}

/** The whole journey log over a game screen, with the warlord to go for next. */
export function JourneyLog(props: { world: World; onClose: () => void }) {
  return <FullLog log={props.world.log} lead={warlordLead(props.world)} onClose={props.onClose} />;
}

/**
 * The last of the journey log along a town's foot, newest line first, with the town's `answer` to
 * what was just done beside its heading.
 */
export function JournalStrip(props: {
  world: World;
  answer: ComponentChildren;
  onFull: () => void;
}) {
  const { log } = props.world;
  const lead = warlordLead(props.world);
  const first = Math.max(0, log.length - 30);
  return (
    <div class="panel journal-strip">
      <LogWindow
        label="Journey log"
        heading="Journal"
        aside={props.answer}
        newest="top"
        rows={4}
        lines={log
          .slice(first)
          .map((text, i) => ({ key: first + i, text }))
          .reverse()}
        tools={
          lead && (
            <p aria-label="Campaign lead">
              <strong>Warlord lead. </strong>
              {lead}
            </p>
          )
        }
        onFull={props.onFull}
      />
    </div>
  );
}

/** The whole journey log, newest first, narrowed by a filter and a search. */
function FullLog(props: { log: readonly string[]; lead?: string | null; onClose: () => void }) {
  const [filter, setFilter] = useState<LogFilter>('all');
  const [text, setText] = useState('');
  const lines = filterLog(props.log, filter, text);
  const tools = (
    <div class="log-tools">
      <label>
        Search{' '}
        <input
          type="search"
          value={text}
          onInput={(e) => setText((e.target as HTMLInputElement).value)}
        />
      </label>
      <div class="tabs" role="radiogroup" aria-label="Show">
        {(Object.keys(LOG_FILTERS) as LogFilter[]).map((f) => (
          <button
            key={f}
            type="button"
            role="radio"
            aria-checked={filter === f}
            onClick={() => setFilter(f)}
          >
            {LOG_FILTERS[f].label}
          </button>
        ))}
      </div>
      <p class="hint">
        {lines.length} of {props.log.length} lines
      </p>
    </div>
  );
  return (
    <Popup size="screen" label="Journey log" title="Journey log" onClose={props.onClose}>
      {props.lead && <p aria-label="Campaign lead">{props.lead}</p>}
      <LogWindow
        label="Journey log"
        lines={lines.map((l) => ({ key: l.key, text: l.line }))}
        newest="top"
        rows={4}
        fill
        live={false}
        tools={tools}
      />
    </Popup>
  );
}
