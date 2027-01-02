import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import './log-window.css';

export interface LogLine {
  key: string | number;
  text: string;
  /** Picked out as just added. */
  fresh?: boolean;
}

/**
 * A log in a window of its own: the only thing on a screen that scrolls. Newest line first, it
 * reads from the top; newest last, it follows new lines unless the reader has scrolled back. A
 * screen reader hears each line as it lands, with `live` on.
 */
export function LogWindow(props: {
  /** The region's name. */
  label: string;
  heading?: ComponentChildren;
  /** Beside the heading. */
  aside?: ComponentChildren;
  lines: readonly LogLine[];
  newest: 'top' | 'bottom';
  /** Its height, in lines of text. */
  rows: number;
  /** Takes the rest of its column instead, `rows` being the least. */
  fill?: boolean;
  /** Off for a log that is read, not followed: a filter would have every line it brings back read out. */
  live?: boolean;
  /** Filters and a search, above the lines. */
  tools?: ComponentChildren;
  /** Shows a Full log button. */
  onFull?: (() => void) | undefined;
}) {
  const { label, heading, lines, newest, live = true } = props;
  const list = useRef<HTMLOListElement>(null);
  /** Whether the last line was in view before the newest came in. */
  const atEnd = useRef(true);
  useLayoutEffect(() => {
    const el = list.current;
    if (el && newest === 'bottom' && atEnd.current) el.scrollTop = el.scrollHeight;
  }, [lines.at(-1)?.key, lines.length, newest]);
  return (
    <section
      class={props.fill ? 'log-window fill' : 'log-window'}
      aria-label={label}
      data-scrolls="log"
    >
      {(heading || props.onFull) && (
        <div class="log-head">
          {heading && <h3>{heading}</h3>}
          {props.aside}
          {props.onFull && (
            <button type="button" class="secondary" onClick={props.onFull}>
              Full log
            </button>
          )}
        </div>
      )}
      {props.tools}
      <ol
        ref={list}
        style={{ '--log-rows': props.rows }}
        role={live ? 'log' : undefined}
        aria-live={live ? 'polite' : undefined}
        aria-label={live ? undefined : `${label} lines`}
        tabIndex={0}
        onScroll={(e) => {
          const el = e.currentTarget;
          atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < 4;
        }}
      >
        {lines.map((l) => (
          <li key={l.key} class={l.fresh ? 'fresh' : undefined}>
            {l.text}
          </li>
        ))}
      </ol>
    </section>
  );
}
