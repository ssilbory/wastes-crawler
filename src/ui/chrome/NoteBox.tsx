import { useLayoutEffect, useRef, useState } from 'preact/hooks';

/** A few lines over a corner of the view, and a More button when that isn't all of them. */
export function NoteBox(props: {
  label: string;
  class: string;
  heading?: string;
  lines: readonly string[];
  onMore: () => void;
}) {
  const list = useRef<HTMLUListElement>(null);
  const [over, setOver] = useState(false);
  useLayoutEffect(() => {
    const el = list.current;
    if (!el) return;
    const measure = () => setOver(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [props.lines.join('\n')]);
  return (
    <section class={`note-box ${props.class}`} aria-label={props.label}>
      {props.heading && <h2>{props.heading}</h2>}
      <ul ref={list}>
        {props.lines.map((l) => (
          <li key={l}>{l}</li>
        ))}
      </ul>
      {over && (
        <button
          type="button"
          class="secondary"
          aria-haspopup="dialog"
          aria-label={`More: ${props.heading ?? props.label}`}
          onClick={props.onMore}
        >
          More
        </button>
      )}
    </section>
  );
}
