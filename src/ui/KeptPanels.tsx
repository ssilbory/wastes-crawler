import type { ComponentChildren } from 'preact';
import { useRef } from 'preact/hooks';
import './panel-fill.css';

/**
 * One panel of several at a time. A panel once shown stays, hidden, so what was typed, picked, or
 * turned to in it is there on coming back.
 */
export function KeptPanels<K extends string>(props: {
  keys: readonly K[];
  shown: string | null;
  panel: (key: K) => ComponentChildren;
  class?: string;
}) {
  const seen = useRef(new Set<string>());
  if (props.shown) seen.current.add(props.shown);
  return (
    <>
      {props.keys
        .filter((key) => seen.current.has(key))
        .map((key) => (
          <div key={key} class={props.class} hidden={key !== props.shown}>
            {props.panel(key)}
          </div>
        ))}
    </>
  );
}
