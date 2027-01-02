import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { TurnView } from '../../render/fight-fx.ts';

/**
 * The turns left this round, in order, each marked by its side (docs/presentation-plan.md, V3):
 * the one being taken, then as many as fit one line. With `arrows`, the rest can be turned to.
 */
export function TurnStrip(props: { turns: TurnView[]; round: number; arrows: boolean }) {
  const { turns, round, arrows } = props;
  const list = useRef<HTMLOListElement>(null);
  const [first, setFirst] = useState(0);
  const [fits, setFits] = useState(turns.length);
  const now = turns[0]?.id;
  const measure = () => {
    const tags = [...(list.current?.querySelectorAll<HTMLElement>('.turn:not(.next-round)') ?? [])];
    // A tag with no room has wrapped to a line of its own.
    setFits(Math.max(1, tags.filter((t) => t.offsetTop === tags[0]?.offsetTop).length));
  };
  useLayoutEffect(measure);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(measure);
    if (list.current) observer.observe(list.current);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => setFirst(0), [round, now]);
  const last = Math.min(first + fits, turns.length);
  const arrow = (to: number, off: boolean) => (
    <button
      type="button"
      class="secondary turn-arrow"
      aria-label={to < first ? 'Earlier turns' : 'Later turns'}
      aria-disabled={off}
      onClick={() => !off && setFirst(Math.max(0, to))}
    >
      {to < first ? '◀' : '▶'}
    </button>
  );
  // As wide as its longest text: one more digit must not push out the turn it counts.
  const widest = `${3 * String(turns.length).length + 5}ch`;
  const more = first > 0 || last < turns.length;
  return (
    <div class="turn-strip">
      {arrows && more && arrow(first - fits, first === 0)}
      <ol ref={list} class="turns" aria-label={`Turn order, round ${round}`}>
        {turns.slice(first).map((t) => (
          <li
            key={t.id}
            class={`turn ${t.side}${t.now ? ' now' : ''}`}
            aria-current={t.now ? 'step' : undefined}
          >
            {t.label}
          </li>
        ))}
        <li class="turn next-round">Round {round + 1}</li>
      </ol>
      {more && (
        <span class="turn-count" style={{ minWidth: widest }}>
          {first + 1}–{last} of {turns.length}
        </span>
      )}
      {arrows && more && arrow(last, last === turns.length)}
    </div>
  );
}
