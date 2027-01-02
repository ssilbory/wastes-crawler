import type { ComponentChildren } from 'preact';
import { useState } from 'preact/hooks';
import type { PageTab } from '../../render/campaign-view.ts';
import { dueTabs } from '../due-tabs.tsx';
import { KeptPanels } from '../KeptPanels.tsx';
import { Pages } from '../Pages.tsx';
import { panelProps, Tabs } from '../tabs.tsx';

/**
 * A town tab's own tabs over one panel. Each panel once seen stays, so a half-made pick in it is
 * there on coming back.
 */
export function TabPanels<K extends string>(props: {
  /** Unique on the page, as in `Tabs`. */
  id: string;
  label: string;
  tabs: readonly PageTab<K>[];
  panel: (key: K) => ComponentChildren;
}) {
  const { id, tabs } = props;
  // The first tab from the start, not whichever comes to be first as others appear.
  const [picked, setPicked] = useState<K | null>(tabs[0]?.key ?? null);
  const shown = tabs.find((t) => t.key === picked) ?? tabs[0];
  if (!shown) return null;
  return (
    <>
      {tabs.length > 1 && (
        <Tabs
          id={id}
          label={props.label}
          fallback="select"
          tabs={dueTabs(tabs)}
          selected={shown.key}
          onSelect={setPicked}
        />
      )}
      <div
        class="panel-fill"
        {...(tabs.length > 1
          ? panelProps(id, shown.key)
          : { role: 'group', 'aria-label': props.label })}
      >
        <KeptPanels keys={tabs.map((t) => t.key)} shown={shown.key} panel={props.panel} />
      </div>
    </>
  );
}

/** A panel of the town's: its heading, what holds for all of it, and then a list or pages. */
export function TownPanel(props: {
  label: string;
  /** Choices and notes that hold for the whole panel, beside its heading. */
  head?: ComponentChildren;
  children: ComponentChildren;
}) {
  return (
    <section class="panel town-panel" aria-label={props.label}>
      <div class="town-panel-head">
        <h3>{props.label}</h3>
        {props.head}
      </div>
      {props.children}
    </section>
  );
}

/** A panel of text and forms, cut into pages. */
export function TownPages(props: {
  label: string;
  head?: ComponentChildren;
  foot?: ComponentChildren;
  children: ComponentChildren;
}) {
  return (
    <TownPanel label={props.label} head={props.head}>
      <Pages label={`About: ${props.label}`} follow foot={props.foot}>
        {props.children}
      </Pages>
    </TownPanel>
  );
}

/** A number to pick, from 1 up. */
export function HowMany(props: {
  value: number;
  onPick: (n: number) => void;
  max?: number;
  /** Its accessible name, when its own words are ambiguous. */
  label?: string;
}) {
  return (
    <label>
      How many{' '}
      <input
        type="number"
        min={1}
        max={props.max}
        value={props.value}
        aria-label={props.label}
        onInput={(e) => props.onPick(Number(e.currentTarget.value))}
      />
    </label>
  );
}
