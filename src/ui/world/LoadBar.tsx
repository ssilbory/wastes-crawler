import type { LoadBar as Bar } from '../../render/load-view.ts';

/** The load in words, and as a bar whose hatched part is what the note tells of. */
export function LoadBar({ bar }: { bar: Bar }) {
  return (
    <>
      <span class="place-load">
        {bar.text}
        {bar.over && <strong class="warning"> {bar.over}</strong>}
      </span>
      <span class={bar.over ? 'load-bar over' : 'load-bar'} aria-hidden="true">
        <span class="own" style={{ width: `${bar.own}%` }} />
        <span class="other" style={{ width: `${bar.other}%` }} />
        {bar.limit !== null && <span class="limit" style={{ left: `${bar.limit}%` }} />}
      </span>
      {bar.note && (
        <span class="hint">
          <span class="load-key" aria-hidden="true" /> {bar.note}
        </span>
      )}
    </>
  );
}
