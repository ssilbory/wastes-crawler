import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { shorten } from '../../render/chip-name.ts';
import { pageOf, pageSize } from '../../render/pages.ts';

/** A step along a list from the item picked, round from either end to the other. */
export function stepFrom(keys: readonly string[], picked: string | null, by: number) {
  const at = picked === null ? -1 : keys.indexOf(picked);
  return keys[(at + by + keys.length) % keys.length];
}

/**
 * One line of buttons with one picked: the crew who can act, or a weapon. A list too long for the
 * line shows the part with the picked one in it. The arrows pick the one before or after.
 */
export function PickRow(props: {
  label: string;
  /** What one is, for the arrows' names: "Previous operator". */
  of: string;
  /** One marked `finished` still picks. */
  items: readonly {
    key: string;
    name: string;
    /** Shown instead where there's no room for the name. */
    short?: string;
    icon?: ComponentChildren;
    more?: ComponentChildren;
    finished?: boolean;
  }[];
  picked: string | null;
  onPick: (key: string) => void;
}) {
  const { items, picked, onPick } = props;
  const line = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(items.length);
  const measure = () => {
    const el = line.current;
    const least = el?.firstElementChild;
    if (!el || !least || el.clientWidth === 0) return;
    const gap = parseFloat(getComputedStyle(el).columnGap) || 0;
    setFits(pageSize(el.clientWidth, parseFloat(getComputedStyle(least).minWidth), gap));
  };
  useLayoutEffect(measure);
  // Read before this render takes the button in focus off the row.
  const focused = line.current?.contains(document.activeElement) ?? false;
  useLayoutEffect(() => {
    const observer = new ResizeObserver(measure);
    if (line.current) observer.observe(line.current);
    return () => observer.disconnect();
  }, []);
  const keys = items.map((i) => i.key);
  const at = picked === null ? 0 : keys.indexOf(picked);
  const first = pageOf(at, fits) * fits;
  useLayoutEffect(() => {
    if (focused) line.current?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus();
  }, [picked, first]);
  const arrow = (by: -1 | 1) => (
    <button
      type="button"
      class="secondary pick-arrow"
      aria-label={`${by < 0 ? 'Previous' : 'Next'} ${props.of}`}
      onClick={() => {
        const to = stepFrom(keys, picked, by);
        if (to !== undefined) onPick(to);
      }}
    >
      {by < 0 ? '◀' : '▶'}
    </button>
  );
  return (
    <div class="pick-row" style={{ '--picks': items.length }}>
      {arrow(-1)}
      <div ref={line} class="actions choice-toggle pick-line" role="group" aria-label={props.label}>
        {items.slice(first, first + fits).map((i) => (
          <button
            key={i.key}
            type="button"
            class={i.finished ? 'pick-finished' : undefined}
            title={i.name}
            aria-pressed={i.key === picked}
            onClick={() => onPick(i.key)}
          >
            {i.icon}
            <span class="pick-name">
              {i.finished && <span aria-hidden="true">✓ </span>}
              {i.short ? <span class="pick-full">{shorten(i.name, 22)}</span> : shorten(i.name, 22)}
              {i.short && (
                <span class="pick-short" aria-hidden="true">
                  {i.short}
                </span>
              )}
            </span>
            {i.more}
            {i.finished && <span class="sr-only">, finished</span>}
          </button>
        ))}
      </div>
      {items.length > fits && (
        <span class="pick-count">
          {at + 1}/{items.length}
        </span>
      )}
      {arrow(1)}
    </div>
  );
}
