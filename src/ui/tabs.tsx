import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';

/** Ids for a tab list and the one panel it shows: the panel takes `panelProps(id, selected)`. */
const tabId = (id: string, key: string) => `${id}-tab-${key}`;
const panelId = (id: string) => `${id}-panel`;

interface TabsProps<K extends string> {
  /** Unique on the page: the tabs' and the panel's ids are built from it. */
  id: string;
  label: string;
  /** `text` is the tab's name in the select, for a label that isn't plain text. */
  tabs: readonly { key: K; label: ComponentChildren; text?: string }[];
  selected: K;
  onSelect: (key: K) => void;
  class?: string;
  /** Turns the tabs into a select when they don't fit in one row, or one column if the CSS says so. */
  fallback?: 'select';
}

/**
 * A row of tabs over one panel. Only the selected tab is in the Tab order; the arrow keys, Home,
 * and End move along the row and select as they go, so a keyboard reaches every tab in one stop.
 */
export function Tabs<K extends string>(props: TabsProps<K>) {
  return props.fallback === 'select' ? <FittedTabs {...props} /> : <TabRow {...props} />;
}

/** The tabs, or a select in their place while an unseen copy of them doesn't fit. */
function FittedTabs<K extends string>(props: TabsProps<K>) {
  const box = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const [fits, setFits] = useState(true);
  useLayoutEffect(() => {
    const measure = () => {
      if (!box.current || !copy.current || box.current.clientWidth === 0) return;
      // Only a column is held to the box's height: a row's box is as tall as what it shows.
      const column = getComputedStyle(copy.current).flexDirection === 'column';
      setFits(
        copy.current.offsetWidth <= box.current.clientWidth + 1 &&
          (!column || copy.current.offsetHeight <= box.current.clientHeight + 1),
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const el of [box.current, copy.current]) if (el) observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div ref={box} class="tabs-fit">
      <div class="tabs-copy" aria-hidden="true" inert>
        <div ref={copy} class={`tabs ${props.class ?? ''}`.trim()}>
          {props.tabs.map((t) => (
            <button key={t.key} type="button">
              {t.label}
            </button>
          ))}
        </div>
      </div>
      {fits ? (
        <TabRow {...props} />
      ) : (
        <select
          id={tabId(props.id, props.selected)}
          aria-label={props.label}
          value={props.selected}
          onChange={(e) => props.onSelect(e.currentTarget.value as K)}
        >
          {props.tabs.map((t) => (
            <option key={t.key} value={t.key}>
              {t.text ?? t.label}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}

function TabRow<K extends string>(props: TabsProps<K>) {
  const keys = props.tabs.map((t) => t.key);
  const onKeyDown = (e: KeyboardEvent) => {
    const at = keys.indexOf(props.selected);
    const to =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? (at + 1) % keys.length
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? (at - 1 + keys.length) % keys.length
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? keys.length - 1
              : null;
    const key = to === null ? undefined : keys[to];
    if (key === undefined) return;
    e.preventDefault();
    props.onSelect(key);
    document.getElementById(tabId(props.id, key))?.focus();
  };
  return (
    <div
      class={props.class ? `tabs ${props.class}` : 'tabs'}
      role="tablist"
      aria-label={props.label}
      onKeyDown={onKeyDown}
    >
      {props.tabs.map((t) => (
        <button
          key={t.key}
          id={tabId(props.id, t.key)}
          type="button"
          role="tab"
          aria-selected={t.key === props.selected}
          aria-controls={panelId(props.id)}
          tabIndex={t.key === props.selected ? 0 : -1}
          onClick={() => props.onSelect(t.key)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}

/** The attributes for the panel under a `Tabs` with the same `id`. */
export function panelProps(id: string, selected: string) {
  return {
    id: panelId(id),
    role: 'tabpanel',
    'aria-labelledby': tabId(id, selected),
  } as const;
}
