import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ItemIcon as Icon } from '../../data/schemas/index.ts';
import type { ItemMark } from '../../render/pixel/items/item-icon.ts';
import type { Place } from '../../render/pixel/items/places.ts';
import { ItemIcon, PlaceMark } from './ItemIcon.tsx';

/**
 * Which line of a list is open, one at a time, and moving the focus to a line's button once it is
 * drawn: opening one, or acting on it, can carry it to another page. `none` is a line that isn't
 * there, for which the focus goes to `box` itself.
 */
export function useOpenLine() {
  const box = useRef<HTMLElement>(null);
  const [open, setOpen] = useState<string | null>(null);
  const next = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (next.current === null || !box.current) return;
    const line = box.current.querySelector<HTMLElement>(
      `[data-line=${JSON.stringify(next.current)}]`,
    );
    next.current = null;
    (line ?? box.current).focus();
  });
  return {
    box,
    open,
    toggle: (id: string) => {
      next.current = id;
      setOpen(open === id ? null : id);
    },
    /** After an action: the line to go to, and whether it stays open. */
    settle: (id: string, stay: boolean) => {
      next.current = id;
      setOpen(stay ? id : null);
    },
    /** Without moving the focus, for a line that has gone. */
    close: () => setOpen(null),
  };
}
export type OpenLine = ReturnType<typeof useOpenLine>;

/** One line of gear or stash. With `lines`, tapping it opens its actions in place. */
export function ItemLine(props: {
  id: string;
  icon: Icon;
  mark?: ItemMark;
  name: string;
  /** Said under the name, in smaller text. */
  detail?: string | null;
  count: number;
  load: number;
  /** Left out where a list has only the one place. */
  place?: Place;
  lines?: OpenLine | undefined;
  children?: ComponentChildren;
}) {
  const { id, name, place, lines } = props;
  const open = lines?.open === id;
  const face = (
    <>
      <ItemIcon icon={props.icon} mark={props.mark} />
      <span class="item-name">
        {name}
        {props.count > 1 && <span class="item-count"> × {props.count}</span>}
      </span>
      <span class="item-load">Load {props.load}</span>
      {place && <PlaceMark place={place} />}
      {props.detail && <small>{props.detail}</small>}
      {place && <span class="sr-only">{place === 'stash' ? 'in the party stash' : place}</span>}
    </>
  );
  return (
    <li class={open ? 'item-line open' : 'item-line'} role="group" aria-label={name}>
      {lines ? (
        <button
          type="button"
          class="item-head"
          data-line={id}
          aria-expanded={open}
          onClick={() => lines.toggle(id)}
        >
          {face}
        </button>
      ) : (
        <div class="item-head">{face}</div>
      )}
      {open && <div class="item-actions">{props.children}</div>}
    </li>
  );
}
